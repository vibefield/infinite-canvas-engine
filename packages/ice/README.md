# @vibecook/ice

**ICE — infinite canvas engine.** Figma-grade infinite-canvas UX as a framework — THE DESK:
every object under the camera drawn by one WebGPU renderer from a CRDT-synced ECS world, the
DOM in screen space. `defineObject` turns a GPU object kind into a canvas citizen — selectable,
movable, resizable, snappable, nested in mini mats, synced over CRDT, undoable per gesture.

Built on [`@vibecook/strata-ecs`](https://www.npmjs.com/package/@vibecook/strata-ecs):
an archetype ECS with reactivity and opt-in Loro-CRDT durable + presence layers.

**Docs:** <https://vibefield.github.io/infinite-canvas-engine/> ·
**Source:** <https://github.com/vibefield/infinite-canvas-engine>

> **0.14.0 (design-015 D5b, 2026-09-26) breaks:** the DOM/R3F widget hybrid is deleted — no `three`,
> no `@react-three/fiber`, no presentation profiles, no React widget faces. `<InfiniteCanvas>` is
> `<Desk>`; `defineWidget`'s `surface`/`component`/`chrome`/`animated`/`preview`/`instancePreview`/
> `sizeMode` are refused; the entries `./r3f`, `./r3f/webgpu`, `./ground*` are gone and
> `./desk`, `./desk/engine`, `./desk/objects` are new. The full list is the changelog's
> `### Removed` under the 0.14.0 release.

**0.26.0** draws a moving host mark without redrawing the whole desk (petition I63-d): while only a
host's pass moves, a frame is the kept copy of the desk's own picture with the hosts' passes and the
marks over it, byte for byte the whole frame. Nothing changes for a desk with no host's pass, and
nothing for a host's code; the changelog's `### Changed` under 0.26.0 says what a caller of 0.25.0
that counts frames by `redraws()` or builds the layer's or the reflector's types by hand notices.

```sh
pnpm add @vibecook/ice react react-dom     # react/react-dom are optional peers
```

```tsx
import { createCanvasEngine } from "@vibecook/ice";
import { deskLayer, inkRaster, penFaces } from "@vibecook/ice/desk";
import { DESK_ENGINE, DESK_OBJECTS, deskPalette, deskTheme } from "@vibecook/ice/desk/objects";
import { Desk, EngineProvider } from "@vibecook/ice/react";
import { createRoot } from "react-dom/client";

// The desk's preset: the six objects, the desk's select tool (a bare-mat drag marquees, shift adds
// to the selection), two-axis scroll panning, pinch / Cmd-or-Ctrl-wheel zoom about the pointer,
// scale-free zoom and zoom-through.
const engine = createCanvasEngine(DESK_ENGINE);
engine.docs.create(); // a local-first document
engine.ops.spawnWidget("desk.note", { x: 120, y: 120, props: { text: "Write something…" } });

// The desk is an OPAQUE layer factory: the renderer, its kinds, the theme, the text raster.
const layer = deskLayer({
  theme: deskTheme("light"), palette: deskPalette("light"),   // the shipped default palette — or your own tokens
  objects: [...DESK_OBJECTS], docs: engine.docs,
  text: inkRaster({ faces: penFaces({ caveat: caveatUrl, "caveat-bold": caveatBoldUrl, kalam: kalamUrl }) }),   // YOUR URLs for the hands' fonts (Caveat, Kalam — OFL; apps/desk/assets/fonts)
});

createRoot(document.getElementById("root")).render(
  <EngineProvider engine={engine}>
    <Desk engine={engine} layer={layer} />   {/* mounts the desk, the adapters, the keymap */}
  </EngineProvider>,
);
```

Everything above ships working out of the box: click/shift-click selection, the
vellum marquee, drag with snap guides drawn as lasers, resize grips, pinch zoom
about the pointer and two-axis scroll panning, mini mats you fly into and out of, a note you
write on in place, pick-up into the hand, per-gesture undo, gesture-aware autosave,
and live presence when you `docs.join()` a room.

## Entry points

| Import | Contents |
| --- | --- |
| `@vibecook/ice` | The headless engine: `createCanvasEngine`, `defineWidget`, `defineTool`, `definePrefab`, the props DSL `p`, the doc kit, presence, and the full ECS vocabulary. |
| `@vibecook/ice/desk` | The desk: `deskLayer`, the kind contract (`defineObject`, `ObjectKind`, `KindProgram`, `ObjectHost`), the provides-keys (`DESK_OBJECT`, `CONTAINABLE`, `PINNABLE`), the ONE editor a kind leases, the text raster, the theme, the renderer (`Ground`) — no kind of its own. |
| `@vibecook/ice/desk/engine` | The raw-WebGPU engine: the device (`acquire`, `adopt`), the `Surface` type (the swap chain itself is `surface()` in `/desk`), shader composition (`compose`, `compile`), pipelines and bind groups, render targets (`Target`, `beginPass`, `readback`), `defineStruct`. No pass ships here — the passes are the desk's. |
| `@vibecook/ice/desk/objects` | The six reference object kinds: note · mini mat · notebook · whiteboard · calendar · photo (`DESK_OBJECTS`) — each its world half, its pass, its WGSL and its DOM half (the note's body, the calendar's input), the kinds' registry (`DESK_KINDS`), the preset (`DESK_ENGINE`) and the default palette; built on `/desk`, `/desk/kit` and `/desk/engine` alone, exactly as a plugin kind is. |
| `@vibecook/ice/desk/kit` | The render kit a kind is written against: the slot's view and its mat (`MatPass`), the lamp and its light, the shared WGSL by name (`kitWgsl`), a container's inside, the service keys a kind lends and uses (`serviceKey`, `TEXT_RASTER`, `PRINT_RASTER`, `BLOB_STORE`, `PICTURE_DECODER`), a container's face law and chip finishes, the one physics every object shares. |
| `@vibecook/ice/desk/bake` | The hand's baker: `bakeHand(ttfBytes, { file })` turns a TrueType face into its `ice-hand/1` atlas — `<name>.hand.json` and an RG8 `<name>.hand.bin`, the ink's edge and the moment the pen reaches each texel — which `/desk/kit`'s `readHandAtlas` reads; a build step, pure (no fs, DOM or GPU). |
| `@vibecook/ice/react` | `<Desk>`, `<EngineProvider>`, hooks (`useCommit`, `useWidgetProps`, `useSelected`, `useUndoStatus`, `usePresencePeers`, …), `attachKeymap`, `<SelectionMenu>`, `<TrayBar>` (the pegboard drawer's handle and its category chips — design-018). |
| `@vibecook/ice/dom` | Screen space only: the canvas host, the pointer adapter, the rAF loop, input ownership, the cursors, `createDeskHost` — for custom shells without React. |
| `@vibecook/ice/devtools` | `attachDevtools(engine)` — strata's observer + profiler in one draggable dock, and the desk's GPU slot (fed by `/desk`'s `handle.profiler()`). |
| `@vibecook/ice/kernel` | Pure math: coordinates, spatial index, snap, wire geometry, the flight maths. Zero dependencies beyond `rbush`. |

## A plugin kind

Whatever a built-in kind does, a plugin kind declares the same way, against `@vibecook/ice/desk` and `/desk/kit` alone — no list
in the engine names a kind (the six reference kinds in `/desk/objects` are built exactly so):

```ts
import { CONTAINABLE, DESK_OBJECT, defineObject } from "@vibecook/ice/desk";
import { PAPER_FINISH, service, serviceKey, TEXT_RASTER } from "@vibecook/ice/desk/kit";

const CHIME = serviceKey<Chime>("clock.chime");   // a service of its own: typed by its key, matched by its name

export const Clock = defineObject({
  type: "acme.clock", version: 1, props: { /* p.* */ },
  kind: clockKind,                          // its world half (resolve · record · hit · chip → { finish: PAPER_FINISH, … }) and its pass
  provides: [DESK_OBJECT, CONTAINABLE],     // it lies on the desk, and a mini mat holds it
  menu: [{ id: "wind", label: "Wind it", glyph: { path: "M12 5v7l4 2" }, run: (api) => { /* api.setProps(e, …) */ } }],
  host: {
    lend: (h) => [service(CHIME, makeChime(h.use(TEXT_RASTER)))],   // what only a browser makes; any kind `use`s it
    text: (h) => [{ part: "clock.label", tap: (t) => labelLease(h, t) }],   // a part that leases the desk's ONE editor
  },
});
```

- **Services** — `serviceKey`/`service`: `KindHost.use(KEY)` in the world half, `ObjectDomHost.use(KEY)` in the DOM half;
  `deskLayer({ services })` lends more from the host. A name lent twice is a mount error; a service whose work lands later calls
  its lend host's `wake()` (the desk's loop sleeps at rest — nothing is polled).
- **Text** — the ONE focused editor is the desk's; a `TextPart` with `tap` is routed every tap and answers an `EditorLease`; one
  without is leased by the kind's own half (`h.editor.lend(lease)`).
- **Placement** — by what an object `provides`: `DESK_OBJECT` (the desk canvas), `CONTAINABLE` (a mini mat), `PINNABLE` (a
  calendar's day); a driver asks `h.provides(KEY)`.
- **Being a container** — `ObjectKind.face` and `faceLaw: { radius, chips, finishes }`; a child's `chip()` names its finish.
- **Held tools and menu acts** — a tool's `glyph` is a name of the bar's set or its own `{ path }`; `menu` acts show for a
  selection of the kind and run through `ops.runMenuAction`.
- **Stills** — `handle.pinAsset(entity, asset)` pins the kind's own `ctx.asset`; and a kind's pixel proof needs no desk layer:
  `createStill({ device, format, size, dpr, objects, stage })` draws ONE frame on your device (Dawn in Node, or a browser's), no
  canvas — `stage` lays its world (`engine.ops.spawnWidget`, `pinAsset`) — and hands back its RGBA to hold to a golden of your own.

React and `react-dom` are **optional** peer dependencies — the core, desk and dom
entries are React-free; `three` is imported nowhere.

## Limits

Measured, not estimated. The bench source in `packages/core/bench/` is the source
of truth; [`docs/benchmarks.md`](https://github.com/vibefield/infinite-canvas-engine/blob/main/docs/benchmarks.md)
records the full output (Apple M1 Max, 2026-07-15; the sections measured on the deleted
hybrid are marked historical).

**Collaboration is the tightest ceiling — plan shared boards around ~3,000
objects.** A local-only document scales to ~100k, but a collaboratively-edited one
is bounded by how fast a peer applies an incoming edit, which still scales with
document size: roughly **3,000 objects for an actively-editing peer**, **~40,000
for a receive-only one**. Partition large shared boards into containers.

**Scale through containers, not flat boards.** Idle frames no longer scale with the
board (872 µs at 100k entities). Camera gestures still can: nested boards stay cheap
(276–460 µs at 10k, 2.6–4.4 ms at 100k), but a **flat, all-active 100k board costs
40–64 ms per gesture frame** — the honest O(N) ceiling, since nothing can be skipped
when everything is active. Containers let active-scoped queries skip whole chunks.

**Opening a big document is a one-time cost**: full-document projection at attach is
~0.3–0.5 s at 10k rows, ~3.2–3.9 s at 100k. Envelope ≈ 100 B/row.

**Deliberately out of scope** — each has a named extension seam rather than a hidden
TODO: a general layout engine (beyond `ops.arrange`), rich text, comments/threads,
and permissions. strata has no authority model, so multi-user trust is the
application's to own.

**The substrate is pre-1.0**: `@vibecook/strata-ecs` minor versions may break APIs.

[Changelog](https://github.com/vibefield/infinite-canvas-engine/blob/main/CHANGELOG.md)
· MIT © James Yong
