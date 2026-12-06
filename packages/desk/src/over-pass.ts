// A HOST'S OVER PASS (petition I65, 2026-12-06): a pass drawn LAST, over the whole presented frame, handed the frame beneath it as a
// texture (`OverFrame.beneath`) — what a host's chrome that bends and softens what lies under it draws with, inside the desk's own
// frame (a canvas cannot read what the page drew behind it, and a pass cannot sample the attachment it draws into). The host brings
// its WGSL and its pipeline; the desk brings the device, the frame's format, the root slot's mat, and each frame's clock, view, size,
// light, theme and the frame beneath. Shaped as a host's pass is (host-pass.ts): made, watched, woken and ended the same way, on a
// door of the same shape (`DeskLayerHandle.overPass`).
//
// With an over pass to ask, the frame's last pass draws into a texture of the canvas's size and format (ground.ts — `over/beneath`, a
// `KeptCopy` of its own) instead of the swap chain; each over pass is asked `prepare` (its own passes may read `beneath` there); then
// ONE pass into the swap chain lays the texture whole — texel for texel what would have been presented — and asks each over pass's
// `draw`. One submit. With none to ask a frame is today's: no texture, no second pass. Only the PRESENTED frame draws them: a
// capture, a still and a held frame's copy and hand never do — a picture of the desk is the desk.
//
// DOM-free and outside host/ (design-015 §3 `desk-dom-free`): the ground draws it, the layer hands it out.

import type { MatLight } from "./kit/light";
import type { MatPass, View } from "./kit/view";
import type { GroundTheme } from "./theme";

/**
 * A HOST'S OVER PASS (petition I65): the host's own drawing over the whole presented frame — the desk's own picture, the hosts' passes,
 * the marks, the drawer, in a held frame the hand's composite — handed that frame as a texture to read.
 */
export interface OverPassProgram {
  /**
   * Unique on a desk among its host's passes, under (`hostPass`) and over: its faults are said under it (`RenderBoundary.host`). Its
   * pipeline's label is best `over/<name>` (the profiler's rows).
   */
  readonly name: string;
  /**
   * Made once, on the desk's device and the frame's format, with the ROOT slot's mat (its view block and gobo, for the light — never for
   * the camera: in a held frame the view block holds the hand's), as a host's pass is made. Inside a GPU error scope: a throw, a
   * rejection or a GPU error refuses it (its door says `refused`) and the desk draws on without it.
   */
  create(device: GPUDevice, format: GPUTextureFormat, mat: MatPass): Promise<OverPass>;
}

/** What one presented frame hands an over pass. */
export interface OverFrame {
  /** The clock the desk's kinds were ticked on for this frame (`performance.now()`). */
  readonly now: number;
  /** The presented frame's camera, box (CSS px) and device px per CSS px — never the hand's. */
  readonly view: View & { readonly dpr: number };
  /** The frame, device px — `beneath`'s size. */
  readonly size: { readonly w: number; readonly h: number };
  /** The Sun or the Moon — what the desk's objects were lit by (the theme's `matLight`). */
  readonly light: MatLight;
  readonly theme: GroundTheme;
  /**
   * THE WHOLE FRAME UNDER THE OVER PASSES — the desk's own picture, the hosts' passes, the marks, the drawer, in a held frame the
   * hand's composite: what the canvas would have held, texel for texel, in its format and its encoding (the desk composites
   * premultiplied colour over its opaque clear colour, so its alpha is 1 wherever the desk drew). Texel (0, 0) is the frame's
   * top-left; its size is `size`. To SAMPLE (bound as a texture, `textureLoad` or a sampler) — never to write: it is no attachment of
   * the host's. No mip chain. Valid from `prepare` to the end of `draw` of this frame; the next frame may hand another object (made
   * again at a new size, after an idle let-go). Every over pass of a frame is handed the same one: the frame with no over pass in it.
   */
  readonly beneath: GPUTextureView;
}

/**
 * An over pass on one device. Each call is asked inside the desk's kind boundary, as a host's pass's is: a throw — and a GPU error its
 * `prepare` or `draw` raises, caught in a validation scope of its own — is a STRIKE against it, and its third ends it (its door says
 * `struck`): the desk draws on without it.
 */
export interface OverPass {
  /**
   * After the frame beneath is drawn, before the pass that lays it: upload what it draws (queue writes) and record passes of its own
   * into `encoder` that read `beneath` (softening the places it stands, say). Returns how much it will draw. 0: `draw` is not asked —
   * and the pass RESTS: the desk's own frames no longer ask it (nor draw the texture for it) until its door's `wake` or its `due`
   * does. The frame it answers 0 in has its texture already: that frame lays it alone.
   */
  prepare(encoder: GPUCommandEncoder, frame: OverFrame): number;
  /**
   * Into the pass that lays the frame on the swap chain, after the lay and after the over passes registered before it. The scissor and
   * the viewport are the whole frame on entry and are set again after. It sets its own pipeline and bind groups, and never ends the pass.
   */
  draw(pass: GPURenderPassEncoder): void;
  /**
   * When the host next needs a frame, on `performance.now()`'s clock: ≤ now — the next frame (asked, resting or not); later — then;
   * Infinity — only on its door's `wake`. Asked after every step, as a host's pass's `due` is. Absent: Infinity.
   */
  due?(now: number): number;
  dispose(): void;
}
