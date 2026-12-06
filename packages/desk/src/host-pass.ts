// A HOST'S PASS (petition I63): the host's own drawing inside the desk's frame — after every object, the live insides and the
// rulers, before the desk's marks and the drawer. The host brings its WGSL, its pipeline, its rows and its textures; the desk brings
// the device, the frame's format, the root slot's view block and gobo (`MatPass`), and each target's camera, size and clock. The
// desk names nothing of what a host draws: it is `Underlay`'s twin above the objects (ground.ts), made and guarded as a kind's pass
// is (kind.ts `KindProgram`, ground.ts `RenderBoundary`), and woken as a kind's desk state is (`KindLocal.due`, `KindHost.wake`).
//
// DOM-free and outside host/ (design-015 §3 `desk-dom-free`): the ground draws it, the layer hands it out
// (`DeskLayerHandle.hostPass`), the still draws it (`StillOptions.hostPasses`).
//
// Two hazards a host's program must keep (petition I63):
//  - IN A HELD FRAME THE ROOT VIEW BLOCK HOLDS THE HAND'S CAMERA. The hand's slot is prepared on the root's passes (ground.ts
//    `renderHeldFrame`): it rewrites the root view block for the pose's camera before the frame's last pass is recorded, and both
//    land before the one submit. A host that read `u`'s camera in its `frame` target would read the hand's. So a host maps the
//    world to its target from `HostFrame.view`, into its own uniforms — it may bind the view block for the light (`lit_gobo`, the
//    gobo's clocks), never for the camera.
//  - ONE SUBMIT, SEVERAL TARGETS. A held frame prepares `hand` and `frame` (and `copy` when its stamp moved) before one submit: two
//    `writeBuffer`s into one buffer leave the last for both passes. A host that draws into more than one target keeps each
//    target's buffer apart (the kinds' rule, kind.ts `RenderTarget`).

import type { RenderTarget } from "./kind";
import type { MatLight } from "./kit/light";
import type { MatPass, View } from "./kit/view";
import type { MarkFrame, MarksInput } from "./marks/layout";
import type { GroundTheme } from "./theme";

/**
 * A HOST'S PASS (petition I63): the host's own drawing inside the desk's frame — after every object, the live insides and the rulers,
 * before the desk's marks and the drawer. The host brings its WGSL, its pipeline, its rows and its textures; the desk brings the device,
 * the frame's format, the root slot's view block and gobo, the frame's camera and clock.
 */
export interface HostPassProgram {
  /**
   * Unique on a desk among its host's passes, under and over (an over pass, petition I65, is said by its name too): its pipeline's label
   * is `host/<name>` (the profiler's rows), its faults are said under it.
   */
  readonly name: string;
  /**
   * Made once, on the desk's device and the frame's format — every target the desk draws into shares it (hold/focus.ts) — with the
   * ROOT slot's mat, as a kind's pass is made. Inside a GPU error scope: a throw, a rejection or a GPU error refuses it (its door says
   * `refused`) and the desk draws on without it.
   */
  create(device: GPUDevice, format: GPUTextureFormat, mat: MatPass): Promise<HostPass>;
}

/** What one target of one frame hands the host. */
export interface HostFrame {
  /**
   * `frame` — the presented frame (at rest; in a held frame, its last pass, over the hand's composite) · `copy` — the desk behind a
   * hand, half dpr, blurred after · `hand` — the object in hand's own target, premultiplied over 0 · `capture` — the capture door's
   * still.
   */
  readonly target: RenderTarget;
  /** The clock the desk's kinds were ticked on for this frame (`performance.now()`); a capture's is the presented frame's. */
  readonly now: number;
  /** THIS target's camera, box (CSS px) and device px per CSS px: a copy's dpr is half, a capture's × its scale, the hand's camera is the pose's. */
  readonly view: View & { readonly dpr: number };
  /** The attachment, device px. */
  readonly size: { readonly w: number; readonly h: number };
  /** The Sun or the Moon — what the objects were lit by (the theme's `matLight`; in the hand, the hand's light). */
  readonly light: MatLight;
  readonly theme: GroundTheme;
  /** The desk's marks as the marks pass will lay them OVER the host this frame, screen px — read only; absent where none are drawn (a held frame, the copy, the hand). */
  readonly marks: MarksInput | undefined;
  /** A capture's own word: `marks: false` was asked (petition I40). Absent outside a capture. */
  readonly capture?: { readonly marks: boolean };
  /** The object in hand, or flying home, while this frame is a held one: its entity and its carry 0..1. */
  readonly held?: { readonly entity: number; readonly e: number };
  /** An object's silhouette as the desk drew it, WORLD units — its kind's `frame` on the geometry last resolved, else its rect; undefined for one this desk never resolved. */
  frameOf(entity: number): MarkFrame | undefined;
}

/**
 * A host's pass on one device. Each call is asked inside the desk's kind boundary, as a kind's pass's is: a throw — and a GPU error its
 * `prepare` or `draw` raises, caught in a validation scope of its own — is a STRIKE against it (never a kind's, whatever the names), and
 * its third ends it (its door says `struck`).
 */
export interface HostPass {
  /**
   * Before the target's pass begins: upload what it draws (queue writes; work into `encoder`). Returns how much it will draw; 0 and
   * `draw` is not asked. A held frame prepares `copy`, `hand` and `frame` before ONE submit, so a pass whose rows differ by target
   * keeps each target's buffer apart (the kinds' rule, kind.ts's `RenderTarget`).
   */
  prepare(encoder: GPUCommandEncoder, frame: HostFrame): number;
  /**
   * Into the open pass. The scissor and the viewport are the whole attachment on entry and are set again after. It sets its own
   * pipeline and bind groups, and never ends the pass.
   */
  draw(pass: GPURenderPassEncoder): void;
  /**
   * When the host next needs a frame, on `performance.now()`'s clock: ≤ now — the next frame; later — then; Infinity — only on its
   * door's `wake`. Asked after every step, as a kind's `due` is. Absent: Infinity.
   */
  due?(now: number): number;
  /** What the host draws into the COPY depends on, beyond the desk's own stamp: a change remakes the copy. Absent: nothing. */
  copyStamp?(): string;
  dispose(): void;
}

export type HostPassState = "pending" | "ready" | "refused" | "struck" | "ended";

/** A host's pass on one desk, as the handle hands it back — and a host's over pass's (petition I65, `DeskLayerHandle.overPass`), the same door. */
export interface HostPassDoor {
  /** `pending` while made · `ready` · `refused` at create · `struck` after three throws · `ended` — removed, the layer disposed or its device lost. */
  status(): HostPassState;
  /** Told at each move, with the reason for `refused`, `struck` and `ended`. Returns the unsubscribe. */
  onStatus(listener: (state: HostPassState, reason?: string) => void): () => void;
  /**
   * Something the host's frame shows moved outside a step: the desk draws a frame (a sleeping loop wakes, `desk:host`; an over pass's,
   * `desk:over` — a frame in which only the over passes moved, asking one that rests again).
   */
  wake(): void;
  /** Disposed after the frame in flight, never inside one. Idempotent. */
  remove(): void;
}
