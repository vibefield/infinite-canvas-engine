# API reference (engine v1 · the desk since design-015 D5b)

Curated reference for the published surface. Source of truth: each package's
barrel (`packages/*/src/index.ts`); design citations in the JSDoc. Everything
listed here is importable from the package ROOT — deep imports are
unsupported and wall-checked.

> **design-015 D5b (2026-09-26) — the desk is the one presentation.** `@ice/r3f`, `@ice/ground`,
> dom's world-space half, core's surface infra, the presentation profiles and the React widget
> faces are DELETED; `<InfiniteCanvas>` is `<Desk>`; a widget's face is its `object` kind
> (`@ice/desk`'s `defineObject`). The break list, export by export, is `CHANGELOG.md`
> `## [Unreleased] › ### Removed`. The sections below are amended at their rows; the retired
> packages' sections are reduced to a pointer so the history stays readable.

**What a landing must pass** (design-013 C4, D-C4.11; design-015 D1): `pnpm run ci` (typecheck ·
lint · tests · the import walls · `gen:check`) and **`pnpm run gate:landing`** — the desk's Dawn
oracle, the desk's own Dawn units (`pnpm --filter ./packages/desk dawn` — M24's live texture and a live
kind's still), the `apps/desk` build, its twenty-one rigs (`rig:parity` first: Chrome against the oracle's
bytes, maxΔ 0 asserted per scene), `pack:audit` and the desk clock's `dts:check`.
The landing gate is separate from `ci` because the oracle needs Dawn, which the
CI runner has not been probed for. A RELEASE adds the audit again from the other
side: `packages/ice`'s `prepack` runs `pack:audit`, so `npm publish` measures the
published bytes rather than trusting the last local build.

## @ice/core

The select tool moves a multi-selection from a selected object or the empty space inside its bounds;
Shift-drag on empty canvas keeps drawing an additive marquee. Locked members stay fixed. Custom carry
widgets can declare `interaction.movable: "selection"`: core moves them with the group while their own
driver handles solo drags. `MovesSelection` is latched on the drag recognizer at pointer-down, so a
custom driver can yield before lifting; `Drags` and `Grab` remain the authoritative claimed set.

### Definition primitives

| Export | Shape | Notes |
|---|---|---|
| `defineWidget(def)` | → `WidgetType` | Props DSL → conflict-group components on a durable prefab; the `object` kind binding (design-015 §5.2 — the FACE, optional: a widget without one is faceless and the desk draws nothing for it) and its `stratum` (`pads` · `sheets` · `things`) and `openable`; `ports`, `container`/`provides`, `interaction`, `renamedFrom`, `behaviors`, `migrate` chain, and a `tray` entry (design-017 §8, K5a — `{ label, props?, take?, local?, hang: { w, h, pegs, accessory }, order?, category? }`: the object's specimen on the pegboard tray, an object's only; validated at definition; K-L2 — a plugin kind declares the same, and the catalog's widgets that carry one ARE the tray's contents; design-018 §6: `category` is the entry's CHIP on the tray's bar — the built-ins file under `paper` (the note, the notebook, the calendar) and `surfaces` (the mini mat, the whiteboard), the example clock under `things`; a plugin's string is its own chip or joins one it names, and an entry with none is laid under All alone. K5b: `props` is the specimen's FACE; `take` what one taken off the tray is made with — absent the widget's defaults, `"face"` the face's props, or a record (`trayTakeProps` reads it); `local: true` draws the specimen, and a copy lifted off it, with its kind's desk state, for a face that lives there — a note's writing, a print's pictures, a pad's print); `heldTools` (each a `mode`/`action` with keys and a `HeldGlyph` — a name of the bar's set or its own drawing `{ path, fill? }`, design-016 K8a) and `menu` (K8a — `MenuActionDef { id, label, glyph?, keys?, on?, run(api, taken?), state?(ctx), choices?(ctx) }`: the acts the selection menu shows for a selection all of whose types declare them, run by `ops.runMenuAction`; `menuActionsFor(entities, menuOf, on?)` is the shared rule; petition I60: `on: "words"` makes an act the words' — offered while its object is written and words are selected, in the words' menu — its `state` and `choices` reading the range (`ctx.range`), a toggle's state its `pressed`). RETIRED at design-015 D5b and refused at definition (the `presentation` precedent): `surface`, `component`, `chrome`, `animated`, `preview`, `instancePreview`, `sizeMode`, the container's `framePreview`, and the three `ice:surface.*` behaviours that chose where a card presented (`domAtRest` · `alwaysGpu` · `alwaysDom` — the S1 gesture-set promotion with them; `git show c5df2c9:docs/api-reference.md` keeps that row). `@ice/desk`'s `defineObject({ type, kind, size, props, container })` is the typed door. |
| `p` | `p.string/number/boolean/enum/json/entityKey` | Every field defaulted; `p.json` is the conflict-coarse escape hatch; `p.entityKey` is the ONLY legal cross-entity reference in durable data. Standard Schema v1. |
| `defineBehavior(name, spec)` | → `BehaviorHandle` | Logic + state as ONE declaration; `store: "durable" \| "runtime" \| "ephemeral"` is REQUIRED and routes everything. See [Behaviors](#behaviors). |
| `defineTool(def)` / `createDrawTool(type)` | → `Tool` | Pure config: `spawnProfile`, `route {canvasDrag, canvasDragShift, widgetDrag, portDrag}` (`canvasDragShift`: what a shift-drag on the bare canvas does — the desk's `deskSelect` marquees on both, with shift adding to the selection), `gates`, `cursor`, `shortcut`. Built-ins: `select`, `pan`, `connect`. |
| `definePrefab(id, def)` | → `Prefab` | The base primitive `defineWidget` sugars over; `store: "durable" \| "runtime" \| "ephemeral"`. |
| `defineComponent/Tag/Relation/Resource` | strata wrappers | Record metadata for sovereignty/devtools; catalog in `@ice/core` ships the full engine vocabulary. |

### The facade

```ts
const ce = createCanvasEngine({ widgets?, retiredWidgets?, tools?, canvasTypes?, rootCanvas?, behaviors?, budgets?, settings?, policy?, compositorDevice?, onGuestFault?, onReflectorFault? });
// the desk's preset: createCanvasEngine(DESK_ENGINE) — @vibecook/ice/desk/objects
// ce: { world, engine, behaviors, stack, runtime, nav, ops, docs, stage, frame,
//       budgets, step(now), dispose() }
```

`retiredWidgets` retains registered widget schemas and their data-prefab versions for existing documents without
compiling those widgets into the active catalog. Retired objects stay out of canvas membership, selection and placement;
no tray specimen or kind runtime is mounted. Their saved cells and peer updates remain intact, and their packs are not
stamped on new documents. A widget cannot appear in both `widgets` and `retiredWidgets`.

- `ce.ops` — `setTool · spawnWidget · deleteSelection · duplicateSelection ·
  setSelection/clearSelection/selectAll · reorder(ids, "top"|"bottom") ·
  zoomToFit/zoomTo/panTo · lookAt(entity, opts?) · enterContainer/exitContainer · cancelActiveGestures ·
  open/putDown/useHeldTool(id, taken?) · runMenuAction(id, taken?, opts?) · layFromTray(type, at)`. `layFromTray` (petition I37) LAYS the tray's own take
  with no drag — what a specimen dragged off the board makes: the type at its natural size, its entry's `take` props, CENTRED on
  `at` (a world point of the current frame), ONE transaction (one undo step), selected, and the board folds as a handed take's
  does; only a type the board hangs now (`trayHung`), refused (undefined) otherwise and while an object is in hand; laid in the
  current frame (a drop's consume into a container is the drag's). `runMenuAction` (design-016 K8a) runs a SELECTION
  MENU act: each selected object's type that declares `id` (`defineWidget({ menu })`) runs its op
  over its own selected objects; false when none declares it, or when every declaring type's act says it is disabled now
  (petition I61). `taken` (petition I62) is the choice a host took of an act that is a choice: a declaring type's `run` is handed it
  only when it is one of that act's choices now and its values fit their fields, and `useHeldTool(id, taken)` holds a held
  action's choice to the same rule. Petition I60 (`RunMenuActionOpts`, the third argument): `{ range: { entity, from, to } }` runs
  a WORDS act (`on: "words"`) once on that object alone, `MenuActionApi.range` the words, its state and choices read over them —
  never on the selection, and an objects act never on words; a words act named without a range runs nothing; a malformed range
  throws.
  `lookAt` (petition I58) TAKES THE PERSON TO AN OBJECT: the camera centred on it in the viewport less `opts.inset` (screen px), at
  the zoom `opts.zoom` gives — `"comfort"` (keep a zoom it reads at and fits at, else in to 50% and never past 100%, or out until it
  fits), `"fit"` (the FIT band), `"keep"` or a number, CameraLimits clamping — the object selected (`select: false` leaves the
  selection), in its own frame. In the current frame the camera flies there as an ordinary camera move (the look flight: the nav
  flight's spring and path, no portal, yielding to a gesture, to any other camera write and to a nav switch); in another frame the nav
  ops run — out to the frame the object's chain shares with the nav stack, then in, every step a cut but the last, which flies and
  lands on the look camera (`NavOpts.landing`: the camera an enter or an exit comes to rest at, its cut unchanged). `transition:
  "none"` and reduced motion snap; the hand lets go, as at a nav cut. False, with nothing changed, for a dead entity, no object of the
  scene, a frame the nav cannot enter or no real viewport. Runtime writes only: no undo step, a read-only document too.
  Every op is one engine-owned write path (one tx / one resource write).
- The pegboard tray's facts (design-017 §2, design-018 §5–§6) are a view's, never synced — world-taking ops beside `ce.ops`:
  `openTray` (refused with an object in hand; gestures in flight cancel) · `closeTray` · `toggleTray` · `scrollTray(world, px)` ·
  `setTrayCategory(world, id)` — the drawer lays only that category's entries ("" all), the board starts again at its top, and a
  category the frame hangs none of falls back to all — and the reads `trayOpen` · `trayCategory` · `trayCategories` →
  `{ id, label, count }[]` (what the CURRENT frame hangs, in the lay's order; the label is the id capitalized) · `trayEntryCount`.
  The board's KEYBOARD FOCUS (petition I37): `focusTray(world, "next" | "prev" | "first" | "last" | type)` → the focused type
  ("" — nothing hung) walks the specimens in the LAY'S order (`trayHung(world)`, the lay's record `TrayContent.order` — row by row,
  across the categories when the drawer shows all or a set, petition I54; from none `next` is the first and `prev` the last; the ends
  stay; an id the board does not hang changes nothing), `trayFocus(world)` reads it (`Tray.focus`); the lay scrolls the specimen it
  moves to into the board's face — once, the least that shows it whole between the header and the foot (and once more after a move of
  the set, I54) — and lets a focus go when its type is laid no more. Nothing draws it: a host rings it (the desk handle's
  `tray.anchor().focused`).
  The board's SET and its HIDDEN types (petition I54): `setTrayOnly(world, types | null)` lays only those object types, across their
  categories in the lay's (category, order, type) order — no tape per category is drawn. The set wins over the category: the op
  writes it "" with the set and the next step's lay writes back "" over one asked meanwhile (`trayCategory` reads it as asked until
  then), so `null` shows every object. A move of the set starts the board at its top, scrolls a focus that still hangs back into the
  face and lets go one that no longer hangs. A set the frame hangs none of (unknown ids, every one hidden, a container that takes
  none of them, kinds the renderer cannot draw) is dropped at the next lay, the category it replaced not restored — a host says it
  again. Read by `trayOnly(world)` — the set as asked (sorted; null — none); what hangs is `trayHung`. Petition I64:
  `setTrayOnly(world, types, { hold: true })` HOLDS it (`Tray.hold`) — it stands whatever the frame hangs of it, an empty face for
  one that hangs nothing, `trayOnly` reading a held empty set `[]`; a set said without the hold, or `null`, lets the hold go.
  `TrayScreenFrame.lay?: { x, w }` — the lay's band when a board runs edge to edge (the lay lays across it and reads a pointer's
  board point from its left edge; the drawer's own rect stays what a pointer is over); `layBandOf(frame)` reads it (the drawer's
  own x and w without one). `setTrayHidden(world, types)`
  keeps types off the board while the desk still draws their objects — no specimen, no press (a take in flight is put back), no lay,
  no count and no category one alone would fill (every type hidden: a count of 0) — read by `trayHidden(world)`. The facade's
  `ops.layFromTray` refuses a hidden type, or one a standing set leaves out, at once, on the facts. `trayCategories` and
  `trayEntryCount` stay the frame's whole hang under a set. Both are facts of the view (`Tray.only`, `Tray.hidden`), never durable:
  a desk remounted on one engine keeps them, a new world (a new engine, a document switch) starts with none; a list that is not an
  array of strings throws, and a fact written by hand that is no list reads as none.
  A shut drawer takes no pointer (design-018 §5 retired the lip's handle): a host opens it by a key or its DOM bar (`<TrayBar>`). An
  open one picks no specimen within its header (design-018 R4 — the renderer's word, the pose frame's `head`): a press there is the board's.
- `ce.docs` — `create() · open(bytes) · join(channel, {presence?, seed?}) ·
  attachPresence(opts) · presence() · current() · close() · undo() · redo() ·
  autosave(storage)`. `attachPresence` (petition I18, 0.8.0) is presence for
  hosts that own their document lifecycle: requires a live document, refuses a
  duplicate, exposes the session through `docs.presence()` (the seam the
  behavior runtime reads — a registered ephemeral behavior leaves dormancy on
  the next publish step), and returns an idempotent, identity-bound inverse
  (leave tombstones flush through still-subscribed outbound — best-effort per
  subscriber: a throwing transport forfeits its own delivery and those peers
  fall back to TTL, observable via `PresenceOpts.onFault`; `close()`/dispose
  run the same teardown). Transport is the caller's: `presence().wire.apply`
  inbound, `presence().onOutbound(send)` outbound. `presence()?.setAway(reason)`
  (petition I42) says the peer is away whatever its pointer does — a host whose
  chrome covers the desk — and `setAway(null)` that it is back (the Documents &
  collab table below says what the cursor facet carries).
- `ce.frame` — the frame gate (`engine.frame`; one gate): `freeze(name)` → an idempotent thaw (refcounted and named, for chrome
  that COVERS the canvas — the loop walks to quiet, takes one settled step, then parks; `stage` is for chrome that recedes it) ·
  `isFrozen` · `isParked` · `holds` · `settleWhile(name, busy)` · `onChange(fn)` (each freeze and thaw — the loop restarts there)
  · **`onParked(fn: (parked: boolean) => void)`** (petition I41): `true` ONCE when the loop has parked — the settle walk's last
  step has ENDED, so the frame the park leaves standing is drawn (`isParked()` turns true as that step is handed out), or the
  first claim refused with no step after it (the settle cap) — and `false` once when the last thaw reopens it, after `onChange`
  (the loop has restarted). Never per frame; a freeze thawed before it parked announces nothing; not replayed on subscribe (read
  `isParked()`); a throwing listener is reported and contained. A host that polled `isParked()` after its freeze listens
  instead. The sleep (K7a): `wake(reason)` · `wakeWhen(name, due)` · `sleepStats()` (the wakes counted by reason).
- `settings` seeds live-tunable resources: `GestureSettings`,
  `PointerSettings`, `CameraLimits`, `SnapConfig` (resource first, reviewed
  constants as fallback).
- Doc-less by construction; ops that need a document throw with guidance.
- **Where an object that comes with no pointer lands** (petition I57) — `resolveFreeSlot(world, size, query?)` → `{ x, y, where,
  frame } | undefined`, a function of the world beside `resolveFrameChildren`/`resolveFrameView` (never an op: it writes nothing).
  The placement authority says whether a type MAY live in a frame and a spawn HOW it hangs; the point was the caller's, and an
  object a tool, a script or a menu makes brought none. This answers it: the nearest free slot to the anchored position (the
  `size` newcomer centred on `query.anchor` — default the view's middle; with no view the middle of what the frame holds), clear
  of every incumbent by `query.gutter` (default `FREE_SLOT_DEFAULTS.gutter`, 24 — the frame's units, never scaled by the zoom); a
  slot wholly inside the view (default what the camera shows of the frame on screen, at its zoom; `view: null` for none; a host
  passes the part its chrome leaves clear) before any that is not; none farther than `query.reach` (default the view's larger side
  plus the newcomer's and the gutter); `undefined` when the reach holds none — the caller decides, nothing overlaps by silence.
  `query.frame` is the board root or a container (its inside, in its own units; default the frame on screen, `frameParent`), and
  the answer names it: `ops.spawnWidget(type, { x: slot.x, y: slot.y, parent: slot.frame })`. `where` — `"anchor"` (the anchored
  position was free), `"view"` (moved, wholly in view), `"reach"` (moved, not wholly inside a view). Occupied: every direct child
  of the frame with a `Position` and a `Size` — taped (`Locked`) objects, pads and sheets too; a container as one rectangle on its
  parent's frame; an object in the person's hand where it is now; a gliding one where it is and where it lands — plus
  `query.avoid`'s rectangles; never landscape (a type declaring `sweepContained`). It reads the world as it stands, not the
  spatial index (the Active set as of the last tick), so it is right out of the tick, under `frame.freeze`, and for a frame that
  is not on screen; a transaction's spawn is in the world after the next `world.sync()`. Equal distances go right, then below,
  then above, then left; the same world answers the same place. Throws on a malformed size, gutter, reach or anchor and with no
  live frame.

### Documents & collab

| Export | Notes |
|---|---|
| `createDocSession(world)` / `openDocSession(world, bytes)` | Under the facade; open NEVER throws — quarantine is a return value. Version gate: `ok / readOnly / migrate / reject`. |
| `runMigrations` | Read-repair at open (facade runs it on `migrate`): per-type chains in ONE `{undoable:false}` tx; concurrent migrators converge. |
| `joinDoc(world, channel, opts)` | §6.5 bootstrap: hello → buffer → snapshot-as-causal-base → drain; 800 ms silence ⇒ seeder. Reconnect = re-join. |
| `broadcastChannelByteChannel(name)` / `webSocketByteChannel(ws)` | `ByteChannel` adapters; anything carrying `Uint8Array` works. |
| `startAutosave` / `restoreAutosave` | Debounce 800 ms, 10 s max-wait, gesture-deferred, quarantine-on-incompatible. |
| `attachPresence` / `installPresence` | Ephemeral peer facets: `PresenceInfo`, `PresenceCursor`, `SelectionSummary`; remote peers project as `Not(Local)`. `installPresence` registers the remote-cursor system in `present` (0.8.0) and its uninstall reaps the pooled cursor entities — detaching on a live document must not strand ghosts. Facade hosts should prefer `docs.attachPresence` (it feeds the behavior runtime's seam; a raw `attachPresence(world, …)` session is real but invisible to `docs.presence()`). `onRemote` fires only for a store event that carries keys (petition I43): Loro's TTL sweep emits every ttl/2 with nothing in it, and a lone desk at rest no longer wakes for it. **Where a peer is** (petition I42): `PresenceCursor { x, y, device, away, canvas }` — `away` while the peer's mouse is out of their host (`PointerOutside`, the dom adapter's `leave` — the window exit, heard from anywhere in the host's document, petition I44) or their host says so (`session.setAway(reason: string \| null)`, `session.away()`: chrome that COVERS the desk — an installed session publishes it between frames, so even under a parked freeze); `canvas` the entered container's durable key, "" at the root (`presenceCanvasOf(world, peerId, keyOf?)` — a keyless container is `~<peerId>/<entity>`, never "" and never another peer's), the coordinates being that canvas's (frame-local). Both written change-only, as x/y are. Core's remote cursors derive NO hand for a peer away or in another canvas than the receiver's (so `@ice/dom`'s chips hide it); the peer entity and its facet stay for a host that draws people itself. The wire is tolerant both ways: the fields default (`false`, `""`), so an older peer reads as present on the root, and an older receiver's `tryCanon` walks its own fields and ignores these. A hand-written facet value (`eph.addComponent`/`edit().set`, which take the full value) now names both. |
| `guardedTransaction(store, world, fn, {undoable?})` | Eligibility-guarded tx — the primitive under `useCommit` and every op. |
| `cascadeDestroy(tx, world, root)` | Containment recursion + wire cascade, one tx. |

### Behaviors

The second product surface: `defineWidget` gives a widget a FACE, `defineBehavior`
gives it LOGIC AND STATE, `defineTool` gives the canvas INPUT POLICY.

```ts
const Layout = defineBehavior("myplugin:layout", {
  store: "durable",          // REQUIRED — see the routing table below
  derived: true,             // output is computed, not authored
  schema: { gapX: p.number({ default: 120 }) },
  phase: "derive",
  reads:  [Position, ChildOf],
  writes: [Position],
  on: { init, update, changed, tick, dispose },
});
```

**Names are `<namespace>:<name>`**, and the namespace is what a plugin host
validates against the declaring plugin id. **`ice:` is RESERVED for the engine's
own behaviours** — it carries the compiler's `orderIndependent` attestation on
declared writes and an exemption from the published-read-surface warning, so
`defineBehavior` refuses any name in it.

**`store:` routes everything.** It is the load-bearing word of every declaration:

| `store` | data is | syncs | undo | write vocabulary | phases | attachment |
|---|---|---|---|---|---|---|
| `durable` | document truth (a named cell on the entity) | every peer; offline-merge | yes (see `derived`) | `ctx.commit(label, fn)` ONLY | `derive` | `tx.attach`/`tx.detach`, or `defineWidget({behaviors})` |
| `runtime` | a session-local rider | no | no | `ctx.write` / `ctx.set` / `ctx.attach` / `ctx.detach`, plus `ctx.commit` | `simulate` · `derive` · `present` · `publish` | `engine.behaviors.attach`, hook-side `ctx.attach`, or `defineWidget({behaviors})` |
| `ephemeral` | THIS peer's presence facet — an implicit SINGLETON on the local peer entity | live peers, while present; TTL | no | `ctx.write(patch)` (no entity — the instance IS the peer) + `ctx.peers()` | `publish` | none; presence-less engines leave it dormant |

**Hooks**, delivered in this order at the behavior's phase, every frame:
`init` (appeared) → `update` (own data changed, by ANY writer — including a
remote peer and an undo) → `changed` (the reads set moved; ONCE per behavior,
not per instance) → `tick` (per instance; opt-in cost) → `dispose` (departed).
The instance list is a SNAPSHOT: a hook that attaches or detaches affects the
NEXT frame.

**`maxFacetBytes`** (ephemeral only, optional — petition I19): the behavior's
own resource claim — a hard ceiling on the canonical UTF-8 JSON bytes of its
COMPLETE facet cell after defaults/merge/serialization. Enforced in production
at both mint paths: an over-budget default fails `defineBehavior` itself (no
residue), and an over-budget `ctx.write` throws BEFORE mutating presence — the
prior facet stays intact, and in-hook the throw rides the ordinary fault
ladder (three strikes quarantine the singleton and withdraw the facet).
Identity-bearing: part of the definition signature and of `describeBehavior()`
(absent = no bound attested), so plugin hosts can require a claim at admission
and budget their transport around the sum of admitted claims.

**`derived: true`** bundles three protections: output commits are forced
non-undoable (⌘Z must never un-derive), a DIFFER drops every write that already
equals the projection (a commit with zero remaining ops opens no transaction at
all), and delivery is SUPPRESSED for instances under a live gesture claim —
coalescing into one delivery against settled truth when the claim clears.
`deriveDuringGesture: true` opts out.

**Motion cookbook.** "How do I animate?" is every author's first question, and
the answer depends on what is moving:

| You want | Use | Why |
|---|---|---|
| Presentation motion (a hover lift, a pulse, a spring) | the behavior's OWN `runtime` data, composed by the face | It is not document truth. Nobody else should see it, and it must not enter undo or the wire. |
| Document geometry that ends somewhere specific | `tx.move(e, to, { animateMs })` inside `ctx.commit` | ONE commit owns the capture, the durable final, and the glide. Retargets a glide in flight rather than restarting it. |
| Per-frame writes to a durable cell | **nothing — this is refused** | The divergence law: durable cells are written live only under a gesture claim or a tween grant, and the framework does not mint a third. A `tick` hook that writes one throws through the armed live writer. |

**`reads:` is a published surface.** The curated list — `Position`, `Size`,
`Opacity`, `ChildOf`, `PrefabId`, `Accepts`, `Provides`,
`Selected`, `Selectable`, `Movable`, `Resizable`, `Solid`, `Container`,
`Visible`, `Culled`, `Camera`, `CameraLimits`, `Viewport` — is a stability
promise. Reading anything else works but dev-warns: recognizers, claims and
gesture bookkeeping are engine vocabulary and change with the interaction stack.
One-tick markers (`WentDown`, `Just*`) are already cleared by the publish slot,
so ephemeral behaviors can never see them.

**Testing.** `createBehaviorHarness(B)` ships with the framework:
`{ world, engine, step(n), spawn(), attach, detach, instances(), commits,
claim(e), pair(), sync() }`. `claim(e)` fakes a live gesture (suppression is
what authors get wrong); `pair()` gives a second engine on the same document
(convergence bugs are invisible on one peer by definition).

**Runtime surface.** `ce.behaviors` — `register(B, {orderKey?, ledger?}?) ·
attach(e, B, data?) · detach(e, B) · has(e, B) · read(e, B) · list()`. Durable
attachment is deliberately absent: it is a document op and goes through
`tx.attach` so it syncs and undoes. Every behavior appears in
`ce.engine.guests.list()` under `behavior:<name>`, sharing one circuit breaker
with every other guest.

**Host contract (0.7.0, petition I16).** Everything a multi-generation host
(one engine per document, plugin code activated once) needs to govern behaviors
it did not write:

- `register(B, {orderKey?, ledger?})` — the keyed lane runs in lexical
  `orderKey` order BEFORE every unkeyed registration; ties and the unkeyed lane
  keep registration order. Re-registering an earlier key reorders execution
  only — collectors, instances, guests and data stay put, and `init` does NOT
  re-run on unaffected behaviors. `ledger` seeds the driven guest's breaker
  state (strikes/suspension persisted by the host across engine generations);
  changes stream out the existing `guests.onLedgerChange`. Ordering vs HOST
  systems, stated: appending (any unkeyed registration; ascending keys — what
  a manifest-ordered host produces) NEVER moves anything, so behaviors keep
  their registration-order interleaving with host `addSystems` calls; only an
  out-of-order keyed insert reinstalls its suffix, which then sits after any
  host systems registered meanwhile. Publish-phase behaviors run from ONE
  stable runtime-owned engine hook, so registering from inside a publish hook
  never costs another behavior its slot.
- `createCanvasEngine({ onGuestFault?, onGuestNotice?, onBehaviorFault?,
  onBehaviorLog? })` — the first pair forwards the `EngineOpts` routes through
  the facade; the behavior pair carries hook + entity provenance. Unrouted,
  faults still reach the console — but a suspended derived behavior means part
  of the document silently stops updating, so hosts SHOULD route these.
- `describeBehavior(B)` — the canonical JSON-safe projection (id, store,
  flags, version, phase, budget, schema with prop specs, classified reads,
  write names, migration sources, hook presence in lifecycle order; no
  functions, no generated component ids, no process state). Build-time manifest
  emission and runtime anti-drift compare against THIS, never a hand-rolled
  serialization.
- Thenable hook returns are FAULTS: detected at the call boundary, attributed
  `(behavior, hook, entity)`, observed so a later rejection cannot go
  unhandled, and escalated straight to the guest strike ladder (an async hook
  is a definition bug — every instance would do it). The continuation cannot be
  cancelled; the guarantee is honest detection, not preemption.
- Ephemeral facets WITHDRAW when their producer stops (I17): unregister,
  suspension, and singleton quarantine all remove the published facet through
  the presence writer (remote tombstone truth, no TTL wait). Resume remints a
  value-suspended facet with declared defaults; a quarantined one returns only
  with a fresh registration. One registration disposer is therefore the
  complete reversible effect for all three store classes — with their
  different data lifetimes intact (durable cells stay document truth, runtime
  riders stay dormant in-world).

**Scale posture.** Designed for ≤~2k ticking instances. Beyond that, the idiom
is ONE behavior on a carrier entity iterating its members — the mind-map shape.

### Extension seams

`ce.engine.addSystems(phase, ...systems)` (11 fixed phases; `defineTickSystem`
for once-per-frame work) · `ce.engine.registerReflector(def)` (post-notify,
the only output writers) · `ce.engine.onPublish(hook)` (presence I/O slot) ·
`ce.engine.enableTelemetry()` / `reflectorNames()` (devtools feed).

## @ice/react

The React face of the desk (design-015 §3): `<Desk>` wraps `@ice/dom`'s `createDeskHost`; the
desk arrives as an OPAQUE layer factory (`layer={deskLayer({ … })}` from `@ice/desk`), so this
package imports neither the desk nor a renderer. The presentation profiles, `WidgetRoot`,
`WidgetPreview`, the surface content seam and the chrome-owner/hidden contexts left at D5b (the
CHANGELOG's `### Removed` lists them).

| Export | Notes |
|---|---|
| `<EngineProvider engine>` | Context root; all hooks require it. |
| `<Desk engine layer keymapOverrides? onReady? className? style?>` | Mounts the desk: `createDeskHost({ container, engine, layer })` + `attachKeymap`. `onReady({ engine, host, layer, focus })`, once per mount — it may return a cleanup, run when that mount ends, before the host goes (StrictMode's discarded development mount included: what `onReady` starts, its cleanup undoes). Unmount disposes the host; the engine outlives it. Children render in the container, above the canvas — screen-space chrome only (§2 law 2). |
| `LayerFactory` / `LayerHandle` / `LayerContext` | Re-exported from `@ice/dom`: the structural seam a layer factory is typed against (`deskLayer` returns one). `LayerHandle.cursors?` is the layer's word on the room's other people (petition I26): `false`, the host mounts no remote cursors. |
| `useCommit()` | `(fn: (tx: GuardedTx) => void, {undoable?}) => void` — THE write path; one call = one undo step. |
| `useBehavior(world, entity, behavior)` | Live behavior data for one entity; `p.json` fields parsed; `undefined` when unattached (a legitimate render state). READ-ONLY — chrome renders behavior state, never writes it. |
| `useWidgetProps(world, entity, type, group?)` | Tier-3 subscription, json-parsed. |
| `useSelected` / `useBreakpoint` / `useWorldComponent` | Equality-suppressed snapshots (strata `get()` returns fresh objects — the hooks cache by shallow-eq). |
| `useTool()` / `useToolState(id)` | `[id, setTool]` over the `ActiveTool` resource. |
| `useUndoStatus()` | `{canUndo, canRedo}` via the `DurableUndoStatus` resource — survives doc swaps. |
| `usePresencePeers()` | Remote peers (`PresencePeer` × `Not(Local)`), membership-keyed stable snapshots. A host that draws them itself mounts the desk with `deskLayer({ cursors: false })` (petition I26), and the desk's remote cursors stay off. |
| `attachKeymap(ce, target?, overrides?)` · `nudgeSelection` · `toggleTape` | Defaults: ⌫ delete · ⌘Z/⇧⌘Z · ⌘D · ⌘A · Esc · arrows nudge (one tx/press) · ⏎ opens / enters · tool shortcuts. All resolve to ops; editable targets and keyboard claims skipped. Esc closes the tray, then puts the object in hand down — in ONE press even while its kind leases the editor (M24 LT2: the claim released with it) — and never for a kind that owns Esc (`open.escape: "kind"`, the type's `heldEscape`: its lease takes the key; Done, a click off it or the pinch put it down). |
| `<SelectionMenu source actions>` · `defaultSelectionActions` · `placeSelectionMenu` · `SELECTION_MENU` · `SELECTION_GLYPHS` · `selectionTaped` | *Marks on the Mat*'s ink bar and the held bar (design-015 §7–§8, D4a/D4b): placed from the desk layer's `selection` anchor. K8a: the anchor's `menu` puts a selection's KIND ACTS first (`SelectionMenuAct` — a type's `defineWidget({ menu })`, run by `ops.runMenuAction`); a held tool's or an act's glyph is a name of `SELECTION_GLYPHS` or its own drawing (`SelectionGlyph` `{ path, fill? }`), and a name the set lacks is marked missing (its initial, `data-glyph-missing`), never drawn as the ellipsis. Petition I60: with the anchor's `words` carrying acts (`SelectionMenuWords`), the bar is the WORDS' row — placed over `words.box` by the same rules, not stepped aside for the writing, a press on it keeping the editor's focus; a toggle's `pressed` shows `aria-pressed` (a kind act's too), a words choice act's cell swaps the row for its choices (I62's `SelectionMenuChoice`: Back first, the `current` one marked, a swatch a dot in the kind's colour, a rule where the group changes), a disabled words act is dim and inert, and a words act runs `ops.runMenuAction(id, taken?, { range })` on the words as the anchor says them at the press; the set draws the ink acts' default names (`pen`, `highlighter`, `strike`, `underline`, `clear-marks`). |
| `<TrayBar source label? keys?>` · `placeTrayBar` · `TRAY_BAR` · `TRAY_BAR_GLYPHS` · `DESK_TAPE` | The pegboard drawer's HANDLE and its FILTERS (design-018 §5–§6, R4), the menu's sibling: two islands under one root. `source` is the desk handle's `tray` door, read structurally (`TrayBarSource` — `anchor()`, `subscribe()`, `toggle()`, `category(id?)`). THE PILL, in the desk's ink (the same `--ice-menu-*` custom properties, declared on its own root — an app re-points both islands alike): shut, a 40 px pill 16 px above the view's foot — the pegboard glyph and "Objects", titled "Objects (A)", `aria-expanded`; out, it rides the drawer's top edge as "× Objects", its bottom at `min(vh − 16, drawer.y − 10)`. THE CATEGORY CHIPS (R4) lie in the drawer's clear HEADER (the anchor's `drawer.header`) as LABEL TAPE — the specimens' own tags, `DESK_TAPE`'s custom properties (the tape, its raised capitals, the chosen cream, the mono face) — All, then the drawer's categories, the chosen one cream tape with ink letters; `aria-pressed`, a `role="toolbar"`; centred on the drawer and in the band, following the slide and fading in over its last part (`smoothstep(0.6, 1, p)`), scrolling inside the band past its width (each end fading where more lies beyond), stepping back by night by the anchor's `night` as the tags do. `placeTrayBar(anchor)` → `{ y, head: { x, y, w, h, opacity } | null }`. Both are written each frame the desk publishes (no render per frame, no rAF of its own) and step aside in hand and with nothing to offer. The pill and the chips' toolbar are `data-canvas-interactive`: the tray's input never takes their downs (a chip never closes the drawer) and the desk's tap lends nothing under them — the header's bare board beside them stays the drawer's. Enter/Space act on a focused button, ←/→/Home/End walk the chips; a pointer's click leaves no focus (Space still pans). |
| `useCanvasCatalog` / `useCanvasTools` / `useCurrentCanvas` / `useCanvasDiagnostics` / `useFramePreview` · `<FramePreviewBoundary>` | The canvas SDK hooks. |
| `useWorld()` | Escape hatch: read + observe only (DEV-warned). |

## @ice/dom

SCREEN SPACE ONLY (design-015 §3, D-D15): `createCanvasHost(container)` (the styled container —
no planes; `CanvasHost { container, dispose }`) · **`createDeskHost({ container, engine, layer })`**
— the vanilla mount: host → the layer factory (`LayerContext { host, world, framePick, pickAt, navGeometry,
heldPose, transitions, catalog, readMarquee }` — `pickAt` the interaction stack's exact pick out of the tick, what a press at a
screen point would touch, which the desk's `handle.pick` answers through, petition I27) → reflectors [ the layer's · cursor · remote cursors — none when the
layer's handle says `cursors: false`, petition I26 ]
→ `attachPointerAdapter(host, queue)` → `attachWidgetFocus(host, lookup?)` → the viewport sync
(one layout read, then a ResizeObserver) → `startRafLoop`. The viewport is the container's LAYOUT size (`clientWidth` ×
`clientHeight`, petition I39) — the box the canvas fills, which no CSS transform on the container or an ancestor changes — and the
adapter maps each client point into that space (kernel `clientToScreen`), so a desk mounted under a host's `scale` draws at its size
and a press lands where it is drawn; a `pointerdown` whose default a listener ahead of the adapter prevented (the desk's editor
claiming a press on the writing it holds, petition I60) lands `surfaceHandled`, as a native control's, its `overInteractive` the
DOM's own verdict — the focus driver's cancel inside a keyboard claim is not a claim; `DeskHost { engine, host, layer, focus,
dispose }` · `startRafLoop(engine)` (rAF + the freeze park) · input ownership (`isEditableTarget`,
`keyboardClaimOf`, `wheelCede`, `KEYBOARD_CLAIM_ATTR`, `CLAIM_OWNS_ESCAPE`) · the focus driver
(`attachWidgetFocus`, `FOCUS_PROXY_ATTR`) · `createCursorReflector(host, readCursor)` ·
`createRemoteCursorsReflector(host, world)` (a room's other people). `LayerContext.ops` (petition I37): the engine's ops a layer
runs on its host's word — `ops.layFromTray`, behind the desk handle's `tray.lay`. The world-space half — the
content and lifted planes, the plane-transform reflector, the DOM widget hosts and writeback, the L1
source canvas, the Widget Surface contract, measurement, the graybox and chrome reflectors, the GL
route — left at D5b. `<Desk>` wires all of this; direct use is for shells without React.
**A secondary button never acts** (petition I28): the adapter enqueues every press with its PointerEvent `buttons`, and only a
PRIMARY press — the left button, a touch, a pen's tip or its eraser end — is a gesture to the interaction stack, so a secondary
(right) or middle press is a POINT whose position, exact pick (`handle.pick`) and hover move with it while nothing selects, drags,
enters, opens or works a part (in the hand too), the middle button keeping only its pan (of the bare mat, and of an object in hand
brought close), and `contextmenu`, which the adapter never listens to, is the host's.
**A resting pointer keeps no desk awake** (petition I33): the adapter DROPS a `pointermove` that says nothing new — no button down
and no press of its own live, and the same position, target, hover verdict and modifiers as the last move it enqueued for that
pointer — so it enqueues nothing: no wake, no step, no `PointerVersion` bump, no touch of the desk's wind (Chromium re-sends a
resting pointer's move on a focus or visibility change, and other windows' input raises trusted moves with no motion). Every press
is untouched — a down, an up, a cancel, and every move while a button is down or a press is live, a held drag's same-position moves
included — and a transition or a wheel starts the comparison afresh, so the first move after one always lands; a
`pointerleave`/`pointerenter` pair at one point changes nothing (the leave below is answered by its enter and says nothing).
`rig:idle` re-sends the resting move, trusted and re-dispatched, and holds the desk at zero submits over 5 s.
**The pointer out of the host** (petitions I42, I44): the mouse leaving the WINDOW, no press of its own live, is heard from
anywhere in the host's document — off the container itself (its `pointerleave`, no related target) or off a host's chrome beside
it (I44: a `pointerout` with no related target, heard on the container's `ownerDocument` in the capture phase) — and said once, a
task later (an enter, or the document's `pointerover` with no related target, that answers it at once cancels it), as a `leave`
input fact at the pointer's last point over the host: off the container the point it left, off the chrome the point of the last
fact the adapter enqueued for the mouse (none: nothing is said). Ingest tags the pointer `PointerOutside` until its next fact of
any other kind, and presence publishes the peer `away`; an enter after a said leave is a move at its point, and a pointer back in
the window over the chrome stays away until it is back over the host. An exit off the container is heard twice and said once.
rig:collab's rows hide a peer whose pointer leaves (a real CDP move past the page's edge, and one off a line beside the desk),
whose host says away, and who is in another canvas.

## @ice/r3f — RETIRED (design-015 D5b, 2026-09-26)

Deleted whole with the `three` and `@react-three/fiber` peers (D-D1): a 3D object is an object
kind with its own pass (the notebook is one). The section this replaced described `createGLBridge`,
`<GLViews>`, `useIslandFrame`, the GL pointer router, the islands and their WebGPU renderer leg —
the CHANGELOG's `### Removed` lists every export, and git history (`git show c5df2c9:docs/api-reference.md`)
keeps the prose.

## @ice/ground — RETIRED (design-015 D5b, 2026-09-26); the desk is `@ice/desk`

The 09-07 engine (the magnet field, the card pass and shell, DomRender · DomCompose · IslandRender ·
VideoIngest, the residency trunk, the copy budget, the shield, the HiC adapter, groundlab) is deleted
whole (D-D3): what it proved carries as law, its `engine/` files ARE the desk's byte for byte (D1),
and its section here is history (`git show c5df2c9:docs/api-reference.md`). The overlay seam
(`overlay` · `soup` · `wires-collect` · `guides-collect`) was not carried as code — the desk's marks
pass draws the guides and the marquee, and a wires pass is owed to the first desk kind with ports.

## @ice/desk

The desk (design-015): every object under the camera drawn by ONE WebGPU renderer FROM THE WORLD;
the DOM in screen space. Entries mirror the umbrella's: **`@ice/desk`** (the root barrel — the
renderer `Ground`/`prepareFrame`/`drawFrame`, `deskLayer(opts)` and its `DeskLayerHandle` (`handle.editor()`
is the desk's ONE focused editor — the desk makes it at every mount, whatever kinds are registered, K8a; `status()` says whether
it draws and `onStatus(listener)` hears each move — a device lost after the boot included, K9 — and `status().faults` (petition I24:
`readonly { kind, reason }[]`, absent while none) names the KINDS the desk draws as MISSING, contained per kind — refused at create, or
quarantined at three strikes; the state stays `ready`, each kind said once (Plugin parity, below, says what a kind's author can expect);
`due(now).kinds[kind]` is `KIND_MISSING` (−1) for one; `setTheme(theme, palette?)` re-dresses the desk, and beside it
`capture({ rect?, scale?, marks? }) → Promise<ImageBitmap | undefined>` is THE CAPTURE DOOR (petition I23): the desk as the LAST PRESENTED frame showed it — the same
camera, theme, marks, hand and tray — as a bitmap of `rect` (CSS px of the view; the whole view when absent) at the view's dpr × `scale` (1; a thumbnail asks
0.25), drawn ONCE MORE from that frame's inputs into a readable still and read back (never a copy kept of every frame, never a frame: no redraw, no wake, the
memory ledger's own `capture` line while the still lives); taken under `engine.frame.freeze` it is the parked frame, live the most recent; `undefined`, never
a throw, while `status()` is `failed` or `degraded`, before the first frame or when the device is lost mid-copy. `marks: false` (petition I40 — "Send to…"'s
still of the objects) draws THAT capture without the selection's marks — no brackets, knobs, member ticks or union, no vellum or fold, no laser, no extent on
the rulers; a taped object's tape and the tray's tags stay — so a selected object comes out as it looks unselected, byte for byte (the oracle's `unmarked`
check over ten stills; rig:capture's row in Chrome), while the selection, the world and the presented frame are untouched: no clear-and-restore, no blink a
peer could see. A marks-off capture is its own picture (never shared with a marks-on one in flight); a `marks` that is not a boolean throws at the call; and `pick({ x, y }) → PickResult | null` is THE
DESK'S PICK (petition I27 — a host's right-click selects the object under the pointer first): the object at a point (CSS px of the view — a pointer event's
client point less the container's rect) as the desk's own pick resolves it — the interaction stack's exact pick, the body a press's `TouchesExact` is written by
(`createDeskHost` hands it to the layer as `LayerContext.pickAt`), so the answer is what a primary click there selects. `PickResult { entity, type, canvas,
part }`: the topmost object by stratum and sibling order through its kind's mirror on the last frame's geometry, its `type` (`PrefabId` — `engine.catalog.widget(type)`),
the `canvas` it lies in (the board root, or the container entered), its kind's `part` there (`""` the object itself; a named part — the calendar's roll — is the
kind's, which a click works and does not select). On a live mini mat's face it is the mini mat: the inside's objects are no members of the frame (a click there
selects the mini mat; `ops.setSelection` takes none of them) — entered, they pick with the mini mat as their canvas. Synchronous and read-only: no redraw, no
wake, no write — it never selects (the host does, `ops.setSelection([entity])`). `null` over the bare mat and its rulers (printed on it), on chrome with no type
(a resize handle), while an object is in hand or the pegboard drawer is out (the desk inert to the pointer), before the first frame, and while `status()` is
`pending` or `failed` (`degraded` picks: the desk still draws, a click still selects); a point that is not two finite numbers throws.
`packages/desk/test/pick.test.ts` and rig:interact's pick row (ten points of a showcase, a right-click's point against a primary click's selection) hold it;
`hostPass(program) → HostPassDoor` is A HOST'S PASS (petition I63): the host's own drawing inside the desk's frame — after every
object, the live insides and the rulers, before the desk's marks and the drawer — `Underlay`'s twin above the objects. The host
brings its program (`HostPassProgram { name, create(device, format, mat) }` — its WGSL, its pipeline, its rows and textures; `mat`
the ROOT slot's `MatPass`, whose view block and gobo it may bind as a kind does); the desk brings the device, the frame's format and,
per target, a `HostFrame`: `target` (`frame` — the presented frame; `copy` — the desk behind a hand, half dpr, blurred after; `hand`
— the object in hand's own target, premultiplied over 0; `capture` — the capture door's still), `now` (the clock the kinds were ticked
on; a capture's is the presented frame's), `view` (THIS target's camera, box and dpr), `size` (device px), `light` and `theme`,
`marks` (the desk's marks as the marks pass will lay them over the host — absent in a held frame), `capture` (`{ marks }`, a
capture's own word: draw nothing with `marks: false` to keep a "Send to…" still free of it), `held` (`{ entity, e }` in a held
frame) and `frameOf(entity)` (an object's silhouette as drawn, WORLD units — map it with `frameOnScreen(frame, { x: view.camX, y:
view.camY, zoom: view.zoom })`; `selectionGeometry(screenFrame, t, alpha)` says how far the selection's pencil stands). A KNOWN LIMIT:
`frameOf` answers the root desk's objects only — the object IN HAND (its record is the hand slot's), an object inside a mini mat's
live inside and one whose resolve threw answer `undefined`, so a host that draws on the held object waits for a later petition. Its
pass (`HostPass`): `prepare(encoder, frame)` before the target's pass begins → how much it draws (0: `draw` is not asked);
`draw(pass)` into the open pass (its own pipeline and groups; the scissor and the viewport are the whole attachment on entry and
set again after); `due?(now)` — ≤ now the next frame, later then, `Infinity` only on its door's `wake` (a host paces itself
through it: `t + 0.75 × P` after drawing at `t` lands on every second vsync at 120 Hz); `copyStamp?()` — what its drawing in
the held COPY depends on (a change remakes the copy); `dispose()`. Made once the ground is here (a call before it waits), in an error
scope of its own over what `create` does before its first await: a throw, a rejection or a GPU error there REFUSES it. Drawn from
the next frame after it is ready. Each call is inside the kind boundary, reported through the boundary's own call for hosts
(`RenderBoundary.host(name, call, err)` — a host and a kind are two things, whatever their names), and its `prepare` and `draw`
each run inside a GPU `validation` scope of their own (unless the boundary's `scopes` are `"off"`): a throw, or a GPU error raised
there, is a STRIKE against the host — never a kind's, never the layer's `degraded` — and its third (`KIND_STRIKES`) makes it
`struck`: out of the frame, disposed. `HostPassDoor { status(), onStatus(listener), wake(), remove() }` — `pending` · `ready` ·
`refused` · `struck` · `ended` (removed — disposed after the frame in flight, never inside one — the layer disposed, or its device
lost), told with the reason; `due(now).hosts[name]` is each standing host's own due (`Infinity` while it is made or says none), so
"why is the desk awake?" names a host. A name is unique on a desk while its door stands. TWO HAZARDS a program keeps: in a held
frame the root view block holds the HAND's camera when the frame's pass runs (map the world from `HostFrame.view` into uniforms of
your own; bind `u` for the light, never for the camera), and a held frame prepares several targets before one submit (keep a
buffer per target). `createStill({ hostPasses })` draws a host's passes in a still (the `capture` target, `now` 0) — a host's own
pixel proof; `createHostPass` is the scoped create both use. `packages/desk/test/host-pass.test.ts` (the ground),
`host-pass-door.test.ts` (the door, the sleep and the wake, the strikes, the end), `still.test.ts` (`hostPasses`) and, on Dawn,
`host-pass.dawn.test.ts` (the ring under the marks, in its band, on the sheet at two cameras, lit by the gobo) hold it;
WHILE ONLY A HOST'S PASS MOVES (petition I63-d) a frame comes from the KEPT COPY of the desk's own picture. When nothing of the
desk moved since its last whole frame — its objects and their insides, the camera, the size and the dpr, a flight, the drawer's
facts, the wind's clocks, the gobo and the tilt (read by value), the theme, the grid, a pin, a kind's own dirt, a live face
playing — and a host's `due` or its door's `wake` is what asks, the frame lays the copy (the clear colour and everything under
the hosts: the mat, the objects, their live insides, the rulers, a departed desk) with one full-screen draw, then the hosts'
passes and the marks from their newest inputs: no build, no kind's `prepare`, one submit, byte for byte the whole frame of the
same inputs. The first such frame after a whole one MAKES the copy (the kinds prepared again from the same records, the desk drawn
into it); a whole frame, a capture, a quarantine or a new canvas size makes the next one make it again. What a host may rely on
there: its `HostFrame` is the whole frame's (`view`, `size`, `light`, `theme`, `marks`, `frameOf` from the last build) with this
frame's `now`, and what it binds of the root slot (`u`, the gobo) is as that frame left it — no host opts in, none changes its
code. Never in hand, never while the drawer draws (out, or something carried), never over an underlay: those frames are whole.
The copy is one texture of the canvas's size and format (`kept/desk`, the memory ledger's `kept` row), made by the first frame
that needs it and let go once no frame has used it for `LAYER_IDLE_MS` (a registered time, `due(now).kept`), at a size change and
with the desk. `stats().frame.kept` says it of the last frame (`made` · `used`; absent: whole), `stats().kept` counts the frames
and the copies and holds its bytes, `perf().kept` and `keptMs` its frames and their main-thread ms; the ground's half,
`Ground.renderKept(inputs, now)` and `encodeKeptFrame` (`keepable`, `samePicture`, `KeptCopy`), is the oracle's too.
`packages/desk/test/kept-copy.test.ts` (the ground), `kept-copy-layer.test.ts` (each input of the picture, the texture's life,
the watch), `kept-copy.dawn.test.ts` (byte for byte by day and by night and through a capture; the numbers) and the oracle's
`kept copy` line hold it;
`overPass(program) → HostPassDoor` is A HOST'S OVER PASS (petition I65): a pass drawn LAST, over the whole presented frame,
handed that frame as a texture to read — what a host's chrome that bends and softens what lies under it draws with, inside the
desk's own frame (a canvas cannot read what the page drew behind it, and a pass cannot sample the attachment it draws into). Its
program and pass are shaped as a host's pass's — `OverPassProgram { name, create(device, format, mat) }`, `OverPass { prepare(encoder,
frame), draw(pass), due?(now), dispose() }` — and made, watched, woken and ended the same way, on the same door. Its frame,
`OverFrame`: `now`, the presented frame's `view` (never the hand's) and its `dpr`, `size`, `light`, `theme`, and `beneath` — a
`GPUTextureView` of THE WHOLE FRAME UNDER THE OVER PASSES: the desk's own picture, the hosts' passes, the marks, the drawer, and in a
held frame the hand's composite. What a host may rely on: `beneath` holds exactly what the canvas would have held, in its format and
its encoding (the desk composites premultiplied colour over its opaque clear colour, so its alpha is 1 wherever the desk drew); its
texel (0, 0) is the frame's top-left; it is the frame's size in device px; it has no mip chain; it is to sample, never to write; it
is valid from `prepare` to the end of `draw` of that frame and may be another object the next frame. With an over pass to ask, the
frame's last pass draws into that texture (`over/beneath`, the canvas's size and format) instead of the swap chain; each over pass is
asked `prepare(encoder, frame)` — it may record passes of its own there that read `beneath` (softening the places it stands in a
small pass of its own, before it draws) — then ONE pass `over` into the swap chain lays the texture whole, byte for byte what would have
been presented, and asks each over pass's `draw`. One submit. SEVERAL over passes draw in the order they were registered, and every
one reads the SAME `beneath` — the frame with no over pass in it: no chain. ONLY THE PRESENTED FRAME draws them: a capture, a still,
a held frame's copy and its hand never do (a picture of the desk is the desk); a held frame's last pass, the one presented, does.
WHILE ONLY AN OVER PASS MOVES — its `due`, its door's `wake`, nothing beneath it moved — a frame lays the same texture again and asks
the over passes alone: no build, no kind's, host's or marks' prepare, one submit (`stats().frame.over.beneath` `used`); anything that
draws beneath it (every input of the kept copy, a host's due or wake, the marks, the drawer, the hand) draws the texture again in the
frame it lands in (`made`), from the kept copy where it can be. A pass that answers 0 from `prepare` RESTS: the desk's own frames ask
it no more, and are today's — no texture, no second pass — until its door's `wake` or its `due` asks it again; the frame in which it
first answers 0 (the texture is chosen before it answers) lays the texture alone. Each call is inside the kind boundary and a GPU
`validation` scope of its own, as a host's pass's is: a throw or a GPU error raised there is its STRIKE, through
`RenderBoundary.host` — a host's passes, under and over, share one namespace on a desk — and the third makes it `struck`, the desk
drawing on without it (the next frame today's). A KNOWN LIMIT, as for a host's pass and a kind's run: a command it records into a pass
is validated when the frame's encoder finishes, unattributed. `due(now).overs[name]` is each standing over pass's due;
`due(now).beneath` is when the texture is let go — once no over pass has drawn for `LAYER_IDLE_MS` (a registered time) — and it is
let go too at a size change, with the last over pass removed, and with the desk. `stats().frame.over` (`{ beneath, drawn }`) says it
of the last frame (absent: no over pass asked), `stats().over` counts the frames in which only the over passes moved and the frames
drawn into the texture and holds its bytes, `perf().over` and `overMs` those frames and their main-thread ms; the ground's half is
`Ground.overs` (`OverSeat { name, pass, rests }`), `Ground.renderOver(inputs, now)`, `idleOver`, `overIdleAt` and `over()`. WHAT IT
COSTS: a desk with no over pass, nothing — no texture, no pass, today's frame to the byte; a desk with one, the texture (four bytes a
device pixel: 23.8 MB at 3024 × 1964) and the lay, one full-screen draw a frame (on Dawn at 960 × 640, below the pass instrument's
resolution; a frame in which only the over pass moved, 0.10–0.16 ms of main thread and one 0.066 ms quantum of GPU).
`packages/desk/test/over-pass.test.ts` (the ground), `over-pass-door.test.ts` (the door, each input beneath, the kept copy, the
texture's life, the watch, the numbers) and `over-pass.dawn.test.ts` (byte for byte with none, with one that answers 0, with one
that draws nothing visible by day and by night; a channel swap and a mirror of `beneath`; the numbers) hold it;
`handle.tray` is the pegboard drawer's door — `open`/`close`/`toggle`/`isOpen`/`scroll`/`state`/`pin`, and since design-018 §5–§6 `category(id?)`, `categories()`, `anchor()` (`TrayAnchor`: the drawer as the last frame drew it — its `header`, the clear band under its edge, included — the view, the theme's `night`, the hand, the entries, the chips) and `subscribe(listener)`, told after each frame that moved what `anchor()` says and never at rest; and the KEYBOARD PATH (petition I37): `focus(next | prev | first | last | type)` (core's `focusTray` — the lay's order, across the categories when the drawer shows all or a set (petition I54); returns the focused type; until the board is first laid, the step after the desk's first drawn frame with the drawer shut or out, there is no order to walk: it answers "" and moves nothing, so a host asks again after it — `subscribe` is told when the board is laid, `anchor().entries` turning non-zero) with `anchor().focused: { id, rect } | null` — the focused specimen's object as the last frame drew it (CSS px `{ x0, y0, x1, y1 }`, the fit a press grabs; `rect` null while the drawer is not drawn), scrolled into the board's face; a focus move is a frame, so `subscribe` hears it; the desk draws no ring — the host rings `rect` — and `lay(id?, { at?, space? })` (core's `ops.layFromTray` through the mount context's `ops`, which `createDeskHost` hands): the focused specimen (or `id`) laid CENTRED on `at` — CSS px of the view (`space: "screen"`, the default; the view's centre when `at` is absent) or a world point (`space: "world"`) — what a drag-off makes, selected, one undo step, the board folding; undefined when refused (nothing focused, a type not hung now, an object in hand); throws with no `ops` in the context or on a malformed point); and the SET and the HIDDEN (petition I54): `only(types?)` (core's `setTrayOnly` — set when given, `null` or `[]` clears; returns the set AS ASKED, sorted, or null) lays only those types across their categories in the lay's order (no tape per category: a host that wants one draws it from each type's `tray.category`), wins over the category (`category()` reads "" while it stands — one asked meanwhile reads back as asked until the next step's lay writes it "" — so clearing the set shows every object), leaves `categories()` and `anchor().entries` the frame's whole hang, and says itself on `anchor().only` (as asked; what hangs is the lay's record, which `focus` walks) — null again when the host clears it or the next lay DROPS it: a frame that hangs none of it (unknown ids, every one hidden, a container entered that takes none, kinds this desk was not mounted with) drops it for good, the category before it not restored, so a host says it again — and a set over new kinds only once the desk that draws them is mounted and `subscribe` reports them; after every set asked here the next frame publishes the anchor, so `subscribe` hears the board's answer even when nothing was re-laid; a move of the set starts the board at its top and scrolls a focus that still hangs back into the face; a host raises the board on a set and focuses `"first"` once `subscribe` tells it the set is laid — and `hide(types?)` (core's `setTrayHidden`, the fact `Tray.hidden`; returns the hidden types, sorted) keeps types off the board while the desk draws, picks and duplicates their objects as ever: no specimen, no press (a take in flight is put back), no `lay` (refused at once), no count and no chip one alone would fill (every type hidden: `entries` 0); both facts of the view — a desk remounted on one engine keeps them, a new world (a new engine, a document switch) starts with none); petition I64: `only(types, { hold: true })` HOLDS the set — never dropped: an empty one, or one that hangs nothing, lays an empty
face (`anchor().only` `[]` for the empty one, the category "", `focus` walking nothing); `null` clears it, and a set said without the
hold keeps the drop rule (a `hold` that is not a boolean throws) — `anchor().hovered: { id, rect } | null`, the specimen under the
pointer and its object as the last frame drew it, as `focused` says the focused one (null with none, or the drawer shut) —
`anchor().drawer.lay: { x, w }`, present edge to edge only: the band the specimens hang across — and `clear(rects?)`, the walnut's:
rects `{ x0, y0, x1, y1 }`, CSS px from the drawer's top-left (`anchor().drawer`'s x and y), where no hole is drilled (each grown by a
hole's reach and 2 px of air), fixed to the drawer — they slide with it and never scroll with the board; set when given (`null` or
`[]` clears), returned as they stand, kept by the next frame (`state().laid.keep`); a rect not four finite numbers in order, or one on
the hardboard, throws, the text raster `inkRaster`/`penFaces`, `decodePicture`,
the kind CONTRACT — `defineObject`/`objectKindOf`/`driversOf`/`hostOf`, `ObjectKind`, `KindProgram`, `KindHost`,
`ObjectHost` (a kind's DOM half, declared: `lend` · `text` · `mount` — design-016 K4b, K8a) —, the builder/pick/ambient/reflector
of `compose`, `instrumentSubmits`, the GPU profiler (design-016 K2: `createGpuProfiler` — the layer's `handle.profiler()`, unarmed until
`arm()` — `instrumentPasses`, `instrumentMemory` under `deskLayer({ gpuLedger: true })`, `ablateKinds`/`withoutKind`,
`traceOf`; `packages/devtools/README.md` says what each number means), the theme (`themeFrom`, `Palette`, `MAT`, … — and `KindPalette`
/ `kindPalette`, petition I46: a kind's `theme(palette, name)` is handed the host's palette with the desk's own role beside its
roles, `cast` — the colour a shadow casts on the mat, the mat's own — so `rgb(palette.cast.css)` follows the mat in every theme; a
caller that asks a kind's `theme` itself hands it `kindPalette(palette)`), `shaderText`
(the desk's WGSL: the kit, the mat, the hold, the marks), `blueNoise`, `createStill` (petition I30 — one still of a desk on the
caller's device, no canvas: Plugin parity, below), the mat config `DEFAULT_MAT_CONFIG`/`GLYPHS`, the springs
`SPRINGS`, the zoom band `ZOOM_MIN`/`ZOOM_MAX`) · **`@ice/desk/engine`** (the raw-WebGPU engine: `acquire`/`adopt`, the
`Surface` type, `compose`/`compile`, pipelines, `Target`/`beginPass`/`readback`, `defineStruct` — the swap chain `surface()` is
`@ice/desk`'s, and no pass ships here) · **`@ice/desk/kit`** (the render kit a kind's pass is written against besides the engine:
the slot's view and its mat, the lamp, `kitWgsl`, a container's inside, the service keys a kind lends and uses, the desk's PEN and
the INK a written object is edited by — petitions I59 and I60, below) · **`@ice/desk/bake`** (the hand's baker, petition I59:
`bakeHand(ttf, { file })`, a face's TrueType bytes in, its `ice-hand/1` atlas out; a build step — pure, no fs, DOM or GPU). The desk
names no kind.
The kit's `portal` piece — `portal_cover`, a fragment's cover through the slot's chain of faces — honours a face's top FEATHER
(design-018 §4, R4: the pegboard tray's face carries one, its top the foot of the drawer's clear header, so its specimens dissolve into the board below it; every kind
that multiplies by `portal_cover` fades with no code of its own). A LAYERED kind (its objects drawn into a target of its own, laid in
one composite) keeps the contract as one object: the kit's composite lays the layer through the slot's chain (`layerComposite`, its
bindings `layerCompositeLayout(device, label)`, and `BoxTargets(device, label, layoutComp, samples, view)` — `view` the slot's view
block, `MatPass.view`).

**The hand's atlas (petition I59, `ice-hand/1`)** — a face's handwriting baked once: `<name>.hand.json` (the face's `family`,
`weight`, `ascent`/`descent` em, `em` texels an em, `range`, `width`/`height`; per decimal code point a glyph's `advance`, `rect`
`[x, y, w, h]`, the pen's `origin` in the rect, its path's `length` em and its `strokes` `[x0, y0, …]` em from the origin, y down,
in written order, one point a dot; `kerning` `"<a>,<b>": em`; `source` `{ file, sha256 }`; `corrections`) and `<name>.hand.bin`
(`width × height × 2` bytes, row 0 at the top: R the signed distance to the ink's edge, 128 the edge (`HAND_ATLAS_EDGE`) and
`(R − 128) / 255 × range` em; G the ARRIVAL, 0..255 = 0..1 along the glyph's whole writing — the moment the nib first covers the
texel, the first stroke to reach it where strokes cross; 0, 0 outside every rect). `readHandAtlas(json, bin)` answers the atlas or
`{ error }` naming the field (a wrong format, a bin that is not exactly the size, a rect leaving the atlas), ignoring fields it does
not know; `glyphOf(atlas, code)`; `handMetricsOf(atlas)` is `HandMetrics` from the atlas — `layoutText` with it places each glyph
where its ink was baked. `HAND_PEN_LIFT` (0.1) and `HAND_PEN_DOT` (0.08) are the em a lift and a dot count in `length`.
`@vibecook/ice/desk/bake`'s `bakeHand(ttfBytes, { file, family?, weight?, em?, codes?, corrections? })` → `{ json, text, bin,
missing, refused }` (`handAtlasText(json)` is the canonical file text; `HAND_GLYPH_SET` — 203 code points: printable ASCII,
Latin-1, ‘ ’ ‚ “ ” „ – — … • € ™; `HAND_INKLESS` — the soft hyphen, baked `{ advance: 0, length: 0, strokes: [] }` whatever the
face draws and kerning nothing, as a browser lays it mid-line; `HAND_CORRECTIONS` per face and glyph, by id). apps/desk's faces:
`apps/desk/assets/hand`, `pnpm --filter desk gen:hands`, held by `gen:check`.

**The pen (petition I59)** — a sheet's writing read in the kind's own shader: the faces lent by name (`HAND_FACES`, `HandFaces`,
`handFaces`, `handFacesOf`), the run (`handRun(layout, atlas, opts)` → five vec4s a glyph after a five-vec4 header, `HAND_RUN`, and
an em grid of the glyphs each cell can meet; `run.missing`), the GPU's half (`handAtlasGpu` — rg8unorm, up to four mip levels made
on the CPU, `handMips`; `handSampler`; `createHandRuns` → `HandRuns`, a kind's runs in one `rgba32float` texture; `handBindings`),
the clock (`createPenClock` → `PenClock`, moments keyed by seed; `penNow`, `PEN_PACE`), the desk's weight `HAND_WEIGHT` (0.007 em)
beside `HAND`, and `handInkAt`, the `hand` piece's CPU twin. How a kind uses them: Plugin parity, "The pen", below.

**The ink (petition I60)** — `kit/ink.ts`, what a written object is edited by. `InkValue { text, seeds, marks }`: one entry a
UTF-16 unit; a mark is four 3-bit fields from the low end — the pen (0 the sheet's own, n `PENS[n − 1]`), the highlighter (0
none, n `HIGHLIGHTERS[n − 1]`), the strike and the underline (0 none, 1 the words' own pen, n ≥ 2 `PENS[n − 2]`) — read by
`penOf` · `highlightOf` · `strikeOf` · `underlineOf`; a newline's is 0. THE CELL: `inkOf(cells, sheetSeed)` and `inkCells(ink)`
(`InkCells`: a kind's `ink` group — `text`, `seeds`, `marks`); `encodeMarks` / `decodeMarks` (runs of `count:mark` in base 36,
the unmarked tail left off; a tolerant reader). THE VERBS, pure: `splice(ink, from, to, words, fresh)` (a replacement keeps the
value its replaced letters all carry, 0 too; where they disagree, or at an insertion, the arrivals join what both neighbours
carry), `carryInk(ink, text, fresh, caret?)` → `{ ink, from, to }` (`carrySeeds` carried to the marks; with the platform's caret
the arrivals end at it), `mark(ink, from, to, change: InkChange)`, `replace` (= `splice`), `lift(ink, from, to)` → `InkPiece {
text, marks }` (never the seeds), `paste(ink, from, to, piece, fresh)`, `cleanPiece(piece, keep, max = 4000)`, `findQuote(text,
quote, occurrence?)` → `InkQuote`, `readWriting(ink)` → `{ text, runs: InkRun[] }`. THE GEOMETRY, over a `HandLayout` (note
units): `indexIn(L, x, y, length)` (the note's caret scoring), `wordAt(text, index)`, `lineAt(L, index)` (the layout's own line,
a broken one with its newline), `spansOf(L, from, to)` → `InkSpan[]` (a rect a line, the caret's height; a sliver past a line the
range runs to the end of), `strokesOf(L, ink)` → `MarkStroke[]` (a stroke a line for each run of one value; a strike's `y` 0.2 em
above the baseline, an underline's 0.15 em under it). `HIGHLIGHTERS` / `HighlighterName` (yellow, green, pink, blue, orange — the
desk calendar's five, whose table in `@ice/objects` is held to them) sit beside `PENS` (kit/text.ts); both orders are stored, so a
name is only ever added at the end.

**The marks the pen draws (petition I60)** — `handRun({ ink, strokes, marked, wash })` (a marks section after the glyphs, each
glyph's pen from its mark), the `marks` WGSL piece (`ink_marks`, below; it composes `hand`), `HandInk.was` and `.over` (the
re-ink), `inkWash` + `HandRuns.wash` (the selection's wash rewritten alone), `PenClock.marks` (`PenMarks`, `StrokeMoment`, `SHOWN`,
`PEN_PACE.reink`, `PEN_PACE.strokes`), `inkMarksAt` (the CPU twin), and the strokes' law (`INK_STROKES`, `INK_MARKS`, `INK_WASH`,
`inkShape`, `inkCentre`, `inkSection`, `washLines`, `strokeValueOf`).

**The written part (petition I60)** — `inkPart(host, { part, label, geometry, ink?, marks?, accepts?, sink?, colour?, keep?, max?,
fresh? })` → `InkPart` (a `TextPart`: `focus`, `editing`, `typing`) — a kind declares its `InkGeometry` (`layout`, `toLayout`,
`toWorld`, `place`, `objectAt?`) and an `InkSink` (`draft`, `caret`, `selection`); the lease is the kit's whole (`rangeBox`,
`caretBox`, `entity`, the marks' keys `INK_KEYS` / `inkKeyOf`), the clipboard in three flavours (`inkHtml`, the piece `{ text,
marks }` read back by `readPiece`; `printable`, the paste's default keep). `inkTyping(opts)` → `InkTyping`: the DRAFT (`begin`,
`input(value, caret?)`, `moved`, `paste`, `lift`, `ink`, `committed`, `commit` — one transaction through `writable(docs)`, nothing
when it nets to nothing —, `end`); its typed-over run is `carryRun` / `keepRun` (`InkTypedRun`), pure, for a typing of another
shape too. Every typing registers on its world (`registerInkTyping(world, cell, door)` → unregister, `InkTypingDoor { type, group,
editing, open, commit, ink }`); `inkTypingOn(world, e, ink?)` finds it. `inkActs({ marks?, ink?, sheetPen?, glyphs?, colour? })` →
the words acts `INK_ACTS` (`ink.pen`, `ink.highlight`, `ink.strike`, `ink.underline`, `ink.clear`; `NO_HIGHLIGHT`): Pen and
Highlight `choices(ctx)` with the letters' common one `current` and each swatch the host's colour (`colour(role)`), Strike and
Underline `state(ctx) → { pressed }`, `run(api, taken)`; each one undoable step on the cell, an open draft landed first; the readers
`inkCommonPen`, `inkCommonHighlighter`, `inkEveryLetter`; the default glyphs the names `pen`, `highlighter`, `strike`, `underline`,
`clear-marks`.

**The kit's WGSL (petition I31)** — what `kitWgsl(names, own, text?)` composes before a kind's own text, in this order, each piece
once however many of its names are asked. Every function, struct and const in them carries a `///` block naming each parameter
with its units and range and saying its answer (`/// →`); `shaderText(KIT_WGSL_FILES)` hands their text with the blocks in it,
`check-docs` holds every declaration to one and pack:audit holds the SHIPPED text to the same. THE CONVENTIONS: world units — one
is one CSS px at zoom 1, x right and y DOWN; CSS px = (world − `u.cam.xy`) · zoom, origin the attachment's top-left; device px =
CSS px · dpr, a fragment's `@builtin(position).xy`; zoom = `mat_zoom(u)` (CSS px per world unit) and dpr = `mat_dpr(u)` (the
attachment's own — below 1 for a thumbnail); the lamp's desk in metres, y up; colours 0..1, sRGB-encoded unless a parameter says
LINEAR.
- **`view`** — `MatUniforms`, the slot's view block, bound as `u` at `@group(0) @binding(0)`: the camera (`cam` — the world point
  at the attachment's top-left, the zoom, the dpr), the view (`view` — its CSS size, the grain's clock, the objects' opacity), the
  lattice, the gobo, the night, the portal chain, the rulers, the light; its JSDoc lists every field with its units.
- **`portal`** (portal.wgsl) — `portal_cover(p_css, u.portals, u.clips, dpr)` → [0, 1]: the cover through the slot's chain of
  faces (1 everywhere at the root, a one-device-px ramp on each edge, a face's top feather) — what every kind multiplies its
  output by; `portal_cover_one`, `portal_cover_grown` and `portal_sd` its parts.
- **`sdf`** (primitives.wgsl) — exact signed distances in the units given, negative inside: `sdf_box`, `sdf_round_box` (its CPU
  mirror is `sdRoundBox`), `sdf_circle`, `sdf_segment` (unsigned), `sdf_rounded_x`; the fillets `op_union_round` and
  `op_isect_round`.
- **`light`** (mat/mat.wgsl; `lamp`, `gobo`, `night` and `noise` name it too) — `mat_zoom` and `mat_dpr`; the noise `hash12` and
  `value_noise` → [0, 1); the sRGB curve both ways (`srgb_to_linear`, `night_encode`), `rgb2hsb` and `hsb2rgb`; the gobo —
  `desk_of(u, world)` (world → the desk, metres), `sample_gobo` → [0, 1] (1 = lit), `lit_desk` and `lit_gobo` (under the light
  the slot is lit by); the day's chain `shade_mat(u, albedo, gobo)` (sRGB in, sRGB out — exactly `albedo` where lit) and the
  night's `night_mat(u, albedo, gobo, noise)` (LINEAR in, sRGB out); `mat_colour`, the MAT's (one albedo into both chains — a
  kind with an sRGB colour splits it as the book's `nb_colour` does); the lattice's `line_coverage`, `grid2`, `line_weight` and
  `mat_albedo`. Under the soft light's text (petition I56, below) the same names, with `soft_layer` and `soft_gobo` beside
  them and the cone's own four as `cone_project_gobo`, `cone_shade_mat`, `cone_night_mat` and `cone_mat_colour`.
- **`ruler`** (mat/ruler.wgsl) — `ruler_ink(u, screen, frag, glyph_tex, samp)` → the rulers' ink coverage, 0..1 (the frame, the
  ticks, the numerals); `ruler_band` and the label arithmetic (`ruler_label`, `ruler_label_len` …).
- **`book`** (kit/book.wgsl over `NbUniforms` and `NbBook`, after `light`) — the 3D kit, a world with HEIGHT (z up off the
  desk): the desk eye `nb_clip` (perspective from an eye above the view's centre — exactly the slot's map at z = 0) and
  `nb_desk_at`; the PCSS shadow `nb_shadow` → [0, 1]; the colour chain `nb_colour`; noise with gradients (`nb_hash`, `nb_vn`,
  `nb_fbm`); the cloth (`nb_cloth`), the paper (`nb_paper`, `nb_ruling`), the cover (`nb_design`, `nb_cover_g`,
  `nb_cover_albedo`), a board's inside and edge (`nb_endpaper`, `nb_board`), a stack's edge (`nb_edge`).
- **`hand`** (kit/hand.wgsl, petition I59 — the desk's pen) — `hand_ink(runs, atlas, samp, base, p, now, aa)` → `HandInk { cover,
  wet, pen, samples, loads, was, over }`: what a sheet's writing lays at `p` (the RUN's units — the layout's, note units from the
  sheet's top-left), at `now` (`penNow(ms)`: whole seconds and ms), `aa` one device px in those units worked out outside any loop.
  Its three textures and sampler are PARAMETERS — the kind's own bindings (`handBindings(prefix)`): the run store (`texture_2d<f32>`
  over `rgba32float`, unfilterable), the face's atlas (`texture_2d<f32>` over `rg8unorm`, every level), a filtering sampler. It
  reads the run's cell under `p` (an empty cell: no atlas read) and samples each listed glyph whose exact turned rect holds `p`,
  once, trilinear at the LOD its texels per px ask, kept half a texel of the coarser level inside that rect (the atlas's levels
  never reach a neighbour's ink); the edge a one-px ramp (capped at the field's reach), moved outward by the run's weight (em —
  `handRun({ weight })`, the desk's `HAND_WEIGHT`); the reveal by the arrival field (a texel shows once the pen's eased progress
  reaches it); the ink laid as the canvas raster lays it — each glyph's bleed stroked as a band about its outline at α × its
  pressure, the fill over it, every glyph over the ones before (source-over); a glyph whose pen changed written over by its new pen
  along its own path (`was`, `over`, petition I60). `hand_load`, `hand_ease` its parts.
- **`marks`** (kit/marks.wgsl, petition I60 — the marks the pen draws; asking for it composes `hand`) — `ink_marks(runs, base, p,
  now, aa)` → `InkMarks { marker, tint, wash, line, pen, loads }`: what a sheet's marks lay at `p` UNDER its ink (the highlighters'
  cover and which; the selection's wash) and OVER it (a strike's or an underline's cover and its pen), read from the run's marks
  section in the pen's units and time; the kind's palette gives the colours and lays them in the paper's order.
- The composite (kit/composite.wgsl — `LAYER_COMPOSITE_FILE`, composed by `layerComposite`) — a layered kind's resolved,
  premultiplied layer laid through the slot's chain.
- `defineStruct` (`@ice/desk/engine`) — `FieldType`'s JSDoc gives each type's alignment and size (`vec3f` 16 and 12 — a scalar
  after it rides in its tail; `mat4x4f` column-major; `array<vec4f, N>` at stride 16) and `defineStruct`'s the placement: each
  field at its alignment, the struct rounded up to 16 so one record is a legal uniform member and storage element alike.

Enabled cutting-mat rulers draw above the slot's objects and nested canvases, below selection marks and tray chrome. Their edge strips reuse the mat pipeline, uniforms and lighting; the background and foreground cover disjoint pixels, so fades do not double-blend and the mat has no extra fragment shading. Bare tray and reading-hand slots do not draw rulers.

**Soft light, and the night's two numbers (petition I56)** — the gobo has two MODELS, `MatConfig.gobo.model`. `"cone"` (and
absent) is the plate thrown from the lamp in perspective and blurred by depth, graded as the reference grades it. `"soft"` lays
the plate FLAT over the lamp's frame, as a plant between a window and a wall is seen, in two layers (`gobo.softLight`, a
`SoftLight`; `SOFT_LIGHT` when absent): each `SoftLayer` states its centre, side, turn, blur disc, opacity and parallax, and the
light its `mirror`, its `sway`, its `shade` (the linear RGB the deepest shade multiplies the albedo's light by; `softShade(depth,
sky, sun)` makes one) and its `nightDisc`. A layer is read through a 12-tap disc on the silhouette's mip chain, which the mat draws
only under this model and only when the silhouette moved; lit stays exactly the albedo. `gobo.strength` states the wind's strength
for the slot (absent: the theme's for its plate; 0 stills the silhouette). All of it is live through `configureMat`. The night
takes two more numbers, on `MatLight` and `NightSpec`: `contrast`, the exponent the eye's reported luminance is raised to (1 and
absent: none), and `fromDay`, 0..1, how far the MAT's night is taken from what its day shows; a `NightSpec` may also state its
`exposure` and `adaptation` in place of the fit. A reading light lerps both.
**The light's two texts.** Soft light and the two numbers are drawn by a second TEXT of the light, never by a branch in
`mat/mat.wgsl`: a branch there moved a last digit in frames that never took it (the device's compiler reorders the chains' float
arithmetic by what stands around it). `setLightText("soft")` is the browser host's door: called ONCE, before the first desk mounts,
it makes the generated module hand `mat/mat.wgsl` with `mat/soft.wgsl` laid after it to every program that composes the light (the
mat, the tray, every kind, a plugin's through `kitWgsl`); `lightText()` reads the text in force. A page has ONE light text: once
any program has composed the light, a call that would change it throws. The choice is per realm: a worker, an iframe or a second
renderer that composes WGSL calls it itself. A host that composes from the files on disk (a Node oracle) uses the
text-composition door, `softLightWgsl(mat, soft)`, with `SOFT_LIGHT_NAMES` the four definitions it renames `cone_…`. Unasked, a
host compiles what it always compiled, and no pixel of it moves. Under the soft light's text the cone is still a config away
(`model: "cone"`), drawn by the same functions inside another text: a shaded pixel's last digit may differ from the cone's own
text (measured on one device: 1 of 255, in at most three bytes of a 600 × 400 frame). Under the cone's text, `model: "soft"`
draws the cone and a night's `contrast` and `fromDay` are not applied; the mat warns once of each.

**The host's chrome on the desk (petitions I20, I21, I26)** — beside `grid` (the root's mat config — its rulers, its gobo; `configureMat`
live), `deskLayer` takes the numbers a host's own chrome sets, read at the mount, each the desk's own when absent: **`hold: { top?,
band?, travelMs? }`** — the held object's reading fit keeps `top` CSS px under the view's top (56; a phone keeps its 60) and `band`
above its foot (72), and the held bar travels `travelMs` (M1; 340) — the bar being the host's, the selection's anchor carries it
(`anchor().held.travelMs`, present only when set; `<SelectionMenu>` follows it); **`tray: { foot?, footFade?, board?, bleed?, nameFont? }`** — the pegboard's laid content
ends `foot` CSS px above the board's bottom edge (0), the header's mirror: the face's clip and the tags end there, the veil lays the
plain board over the foot and feathers it, the scroll's range grows by it so the last line is still reached, and core never hovers or
takes a specimen there (the pose seam's `TrayScreenFrame.foot`); the board runs to its edge. `footFade` sets the fade above this inset
(default 32 CSS px, 0 for a hard edge) independently of the header. `board` (petition I64): `"hardboard"` (the default) or `"walnut"`
— oiled walnut, its eased 2 px edge, round holes drilled blind on a square pitch centred on the board, every specimen's name carved
into the wood and filled (no tape; no hole within 7.2 px of a name), a program of its own made at the mount (`trayShaders(text,
{ walnut: true })`). With the walnut: `bleed: true` runs the board edge to edge — the view's width, square at the top, its holes off
both sides, its own shadows — while the specimens hang in the middle (the lay's band, `drawerLay`; `anchor().drawer.lay`); and
`nameFont`, the CSS family the names are cut in (600 10.5 px, tracked 0.25; the desk's `nameRaster` waits for the face to load; a
host may lend its own raster as `TRAY_NAMES`). A malformed number, an unknown board, a bleed or a `nameFont` without the walnut, or a
`nameFont` that is not a family throws at the mount, by its name.
Tray specimens retain their entry's `hang` metadata for layout, but the renderer draws only the objects and their labels: no hooks,
clips, shelves, rails, or mounting shadows.
And **`cursors?: boolean`** (petition I26; `true` when absent) — a host that draws the room's people itself (VibeField, each by face,
from `usePresencePeers`) passes `false`, and the host the layer is mounted in (`createDeskHost`, `<Desk>`) mounts no remote cursors:
no plane, no reflector. The layer says it on its handle (`DeskLayerHandle.cursors`, read at the mount), where the host reads it
(`@ice/dom`'s structural `LayerHandle.cursors?`); the presence session, core's derived hands (`CursorVisual "remote"`),
`usePresencePeers` and the OS cursor are untouched. Their reflector is the desk host's one OBSERVING reflector (the desk's and the OS
cursor's are `always`), so it is what arms the world's reactive layer — and strata's dev access enforcement with it — at the mount;
with it off, the world arms at the host's own first observer (`usePresencePeers` is one).

**The kind set — fixed for a layer's life (petition I25)** — a desk draws its objects by the kinds it was MOUNTED with: the
catalog's object types and `deskLayer({ objects })`, read once at the mount and compiled there (`Ground.create`). Registering a type
after the mount adds no kind. Under `createDeskHost`/`<Desk>` the catalog is the engine's, which `createCanvasEngine` builds once; a
catalog a host hands a layer itself (the context's structural `catalog`) is read at the mount alone. An object of a type whose kind
the desk was not mounted with wears the missing face (petition I24's, pickable by its box), the desk says so once a type on the
console ("… remount to draw it"), and the tray hangs no specimen of it — core's lay included (petition I38: the desk answers the
pose seam's `draws(type)` by its kind set, so a kind it cannot draw is never laid — no invisible hang to press, no entry counted, no
category chip left empty; a `TrayPoseSource` that says nothing hangs every entry). A host that changes its kinds — a plugin enabled, updated or
removed — REMOUNTS the layer on a new generation (a new factory: `<Desk>` disposes the mount and mounts the new one; `createDeskHost`
is disposed and made again), on a new engine when its catalog changes: the desk resolves an object's type through the engine's
catalog, and on one engine a remount compiles that catalog's kinds again (VibeField's generation is both, its B4 remount; making
the engine and reopening the document are the host's cost, not counted here). What a remount costs, measured by `rig:remount` — the
showcase (the six kinds and the clock, one of each) remounted five times a run, ten runs, on an Apple M1 Max (macOS 26, Chrome 154
headless, 1200 × 800 @ 2): the device in hand 4–6 ms, the passes compiled 34–52 ms, the first frame presented 92–124 ms after the
mount (each run's medians 4.3–5.4 / 35–40 / 100–113 ms) — two runs under another landing gate's load (14–21) included. The page's
first mount, cold, is 30–38 / 173–210 / 188–236 ms at load 5–14, and 45–102 / 215–274 / 245–301 ms under that load: a COLD mount
past 250 ms, which no remount came near (≤ 124 ms). A remount compiles the same programs again, warm (a fifth of the cold compile here); a
plugin whose program changed pays that program's cold compile on top (not measured). A host veils it or not on these; each mount
reads its own off `perf().boot` (`DeskLayerBoot`: `device`, `compiled` — the status `ready` —, `presented` — the first frame's GPU
work done —, ms since the mount, each absent until it happens). A document survives a remount untouched — the layer holds
no document state: it draws what it reads from the world, the document is the engine's, and a typing session open at the unmount
commits as it ends (the editor's lease ends with the desk). Proven by `packages/desk/test/kind-set.test.ts` (no commit across an
unmount and the next mount, the snapshot byte for byte; the next generation draws the same objects), by
`packages/objects/test/note-session.test.ts` (the session open at the editor's dispose commits once) and by `rig:remount` (the
showcase's document across five remounts, its snapshot's sha-256 unchanged, no outbound commit). Nothing outlives its generation:
the memory ledger reads zero after each unmount, a generation with a kind refused at create and one quarantined included. The door —
a kind replaced on a live desk (`handle.kinds.replace`) — is deferred: a remount's first frame is within 250 ms here.

**Plugin parity (design-016 K-L2, K8a)** — whatever a built-in kind does, a plugin kind declares the same way, and no list in the
engine names a kind:
- **When your kind is compiled** (petition I25): at the layer's mount — a desk's kinds are the set it was mounted with, and a host
  that registers, updates or removes one remounts the desk (the kind set, above).
- **Services**, an open registry by typed key (`@ice/desk/kit`: `serviceKey<T>(name)`, `service(key, value)`, `Services`): the host
  lends `TEXT_RASTER`, `HAND_FACES`, `PICTURE_DECODER`, `BLOB_STORE` (`deskLayer({ text, hand, blobs })`) and more by key
  (`deskLayer({ services })`);
  an object's DOM half lends what only a browser makes (`defineObject({ host: { lend: (h) => [service(KEY, value)] } })` — the
  calendar's `PRINT_RASTER`), handed a `LendHost` (`use` + `wake`: a service whose work lands later wakes the sleeping loop, K7a);
  any kind's world half `use`s one (`KindHost.use?.(KEY)`), a DOM half too (`ObjectDomHost.use`). Keys match by NAME; a name lent
  twice is a mount error. The desk's own doors (`pass`, `children`, `drawn`, `budget`, `rasters`, `remake`, `wake`, `redraw`,
  `keyOf`, `frames`) stay `KindHost` fields — never lent. Every seam wakes the sleeping loop where it changes something visible: the editor's lease
  (`compose.wake`), a lent service's landing (`LendHost.wake`), a menu act's writes (the document's outside door).
- **The pen** (petition I59; `@ice/desk/kit`): a kind that writes uses the host's faces (`HAND_FACES` — `deskLayer({ hand })`, the
  browser's `handFaces` by URL, or `handFacesOf` in Node), lays its words by the face's own metrics (`handMetricsOf`), asks the
  desk's pen clock when each glyph was written (`createPenClock().look(key, { layout, seeds, atlas, now, how })` — `typed`,
  `arrived`, nothing at first sight; keyed by seed), packs them (`handRun` — in the desk's weight, `HAND_WEIGHT`, if it writes as the
  note does) into its run store (`createHandRuns(device)` — the record carries the base), and calls `hand_ink` in its fragment over
  `handAtlasGpu(device, atlas).view`, `handSampler(device)` and its store's view, `penNow(now)` in its uniform. Its tick asks
  `KindHost.redraw()` while `clock.tick(now)` says the pen moved and its `due` folds `clock.due(now)`: the writing moves with no
  record remade. A sheet with a glyph the face lacks (`run.missing`) keeps its own raster. `handInkAt` answers the same as
  `hand_ink` on the CPU. A face lent and still on its way says so (`HandFaces.loading(name)`, optional; the browser's `handFaces`
  answers it), so a sheet waits blank rather than drawing a stand-in hand. A kind that keeps marks builds its run from its ink
  (`handRun({ ink, marked, wash })`) and lays `ink_marks` beside `hand_ink`. The note is the worked example (`@ice/objects`' paper).
- **Live faces** (M24, design-019 — PROPOSAL rev 1): a kind's face fed by a HOST's source, the texture on the desk's device. The host
  lends `LIVE` (`@ice/desk/kit`: `LiveSources.open(key, spec, arrived) → LiveFace`) and makes each face's texture with
  `createLiveTexture(device, { label, … }) → LiveWriter` (one copy into level 0 per present; a `VideoFrame` closed by the writer) —
  the HOST's half, on `@ice/desk` beside `deskLayer` and OFF the kit (petition I51, M24 LT4: `createLiveTexture`, `LiveWriter`,
  `LiveTextureOptions`, `LiveImage`, `LiveRect`, `stillLive`, `LiveStill`): a kind is handed the kit whole and never makes a face. The
  kind opens a face per object by its DURABLE key (`KindHost.keyOf(e)` — strata's document key: the same on every peer and across a
  reload), takes once at the open and then on each arrival (`arrived` → `KindHost.wake()`; its tick `take()`s; a face that landed asks
  `KindHost.redraw()` — the frame drawn again, NO record remade — and the tick answers false), draws `face.texture()` (`LiveTexture`:
  `view()`, `revision`, `epoch`, `logical` — the DISPLAYED frame's logical size, what each present said: `present(source, rect?, logical?)`,
  its texels when none (M24 LT2); `prepare(encoder, liveDepth(face, px))` makes its mips into the frame's encoder as deep as they are
  read), and tells the host what it sees: `createSight(host.frames)` folds its prepares' `saw` into `Seen` per entity per frame (the
  desk copy behind the hand and a capture never count — a face behind the hand reads unseen; a face whose rect does not MEET the
  slot's box is not seen though its record was prepared within the kind's reach, and one straddling the edge is seen at its whole
  px — petition I50), and its law hands `face.demand(d)` a `LiveDemand` change-only. A still draws one from committed bytes:
  `createStill({ services: [service(LIVE, stillLive(device, …))] })` (`stillLive` is the still host's: `@ice/desk`).
- **The hand's input to a kind** (M24 LT2, design-019 §5): IN HAND a kind is TOLD what the hand did — `KindLocal.held(e, events)`, once
  a frame something happened, `HeldEvent`s in its held extent's units (centred): `pointer` (`down`/`move`/`up`, the kind's `part`,
  `button`, `buttons`, `count` — 1, 2, 3 within the desk's multi-tap window and slop: core's `HeldPress.count`) for a press ON the object
  and the moves between presses (a pan, a press on the soft desk and a secondary's are the hand's: never told), and `wheel` when its
  `open.wheel` is `"kind"` (a plain wheel while it is held is the kind's, told with its point — the hand never pans for it; ⌘ and
  the pinch zoom the hand). It never reads core's pointer components. `open.cursor(ctx)` names the cursor over its named parts
  (`HeldCursorContext`: `entity`, `part`, `local`; the container shows it above the desk's own), and `open.escape: "kind"` keeps
  Esc its own. A kind names the part that takes presses in hand only (`ctx.held`): at rest a named part takes the desk's drags and
  taps. Keys, text and the IME reach it through the one editor its DOM half leases (below); a live kind sends what it is told to
  its face (`face.input`) in the displayed frame's logical coordinates.
- **Text input**: the ONE focused editor is the DESK's (`handle.editor(): DeskEditor`, `ObjectDomHost.editor`), made whatever kinds
  are registered; a kind declares its TEXT PARTS (`host: { text: (h) => TextPart[] }`) — a part with `tap` the desk routes every
  tap to (`TextTap`: the world point, the stack's exact hit), answering an `EditorLease` (`part`, `label`, `value`, `input`,
  `keydown`, `caret`, `place` → `EditorPlace`, `idle`, `ended`, `live`, and — M24 LT2 — `compose(text, caret)` / `commit(text)`: a
  lease that declares `compose` is told the IME's composition as it runs and its commit, instead of the field's values meanwhile); a
  part without one is leased by the kind's own half at event time (`h.editor.lend(lease)`). The note's body (`NOTE_BODY`) and the
  calendar's day line (`CALENDAR_LINE`) are two such parts. THE RANGE AND THE CLIPBOARD (petition I60), all optional:
  `indexAt(wx, wy, hit?)` (where the part's writing lies — `hit` the stack's exact hit under a press) has the editor CLAIM a primary
  mouse or pen press there under the select tool (its default prevented: the adapter lands it `surfaceHandled`, so no carry, marquee
  or pan) and turn a drag past the slop, a second click (`rangeAt(i, "word")`), a third (`rangeAt(i, "line")`) and Shift into the
  textarea's own range — a release within the slop still a tap — told with the caret (`selection(from, to)`; never stored);
  `lift(from, to)` → `EditorLift` (`text`, `html?`, `piece?`) takes the field's copy and cut (`text/plain`, `text/html`,
  `PIECE_FLAVOUR` = `application/x-ice-ink+json`), `lay(EditorPaste, from, to)` → boolean a paste (the piece when the clipboard holds
  one, else the plain words); `DeskEditor.write(text, from, to)` writes the field as an input would (the platform's own editing first,
  so ⌘Z in the field undoes it). WHERE A RANGE LIES, optional too: `rangeBox(from, to)` → `RangeBox { x, y, w, h }` (a world box — on
  a turned part the box of the turned corners) brings the selection menu to the words selected while the lease is lent
  (`SelectionAnchor.words`), for the object the lease names (`entity`), else core's `Editing`; `caretBox(index)` gives the anchor the
  caret's place while the range is empty (`SelectionAnchor.caret`, `CaretAnchor { box, entity, at }`); `DeskEditor.pressing()` says a
  press the editor claimed on the writing is down. THE HOST'S ITEMS: `DeskEditor.command("cut" | "copy" | "paste" | "selectAll",
  opts?)` (`EditorCommand`, `EditorCommandOptions`) → Promise<boolean> does on the lent field what the keys do — the platform's own
  copy and cut first, so a bar writes the lease's flavours, else the async clipboard (a cut deletes once the words landed); a bar's
  paste reads the clipboard where the page may, the editor's last lifted piece in place of its words when they are its, and alone
  where nothing can be read; `command("paste", { text })` reads no clipboard and lays `text` (the kept piece when its words are
  exactly `text`). A host's bar prevents the default of its buttons' `pointerdown` and `mousedown` so the field keeps its focus and
  range; a right press on the lent writing keeps it too. The note's body declares them all; a kind gets them whole from the kit's
  written part (`inkPart`, above).
- **Placement by provides-keys** (`@ice/desk`): `DESK_OBJECT` (the desk canvas places what provides it), `CONTAINABLE` (the mini
  mat holds what provides it), `PINNABLE` (the calendar pins it to a day — `KindDriverHost.provides(key)`).
- **Chips and containers**: a kind's `chip()` names its `finish` (`ChipFinish`, open — the kit's `PAPER_FINISH`/`VINYL_FINISH`, or
  a preference list); a container kind declares `faceLaw: FaceLaw { radius, chips, finishes }` — its face's corner, its chip cap,
  the finishes it draws; a chip in none of them is left out and counted (`BuildWork.unchipped`).
- **Held-tool glyphs**: `HeldGlyph` — a name of the bar's set or the tool's own drawing (`{ path, fill? }`); the held bar marks an
  unknown name missing (its initial, `data-glyph-missing`), never drawing another glyph.
- **Words in hand** (petition I22): a kind's `open.readout` — a string, or `(ctx: HeldReadoutContext) => string | undefined` reading what
  its held tools' acts read (`world`, `entity`, `props()`) and its desk state (`local`) — is carried on the selection's anchor as
  `held.readout`, recomposed with it (every frame drawn while held), for a host's bar to print; none, "" or a non-string — no word; a
  throw is caught at the kind's boundary and said once. The notebook says its page ("Page 2"), the calendar its month ("September"), and
  the example's desk clock (`examples/desk-clock`) the time its hands show — a plugin's word, declared as a built-in's.
- **A held tool's state** (petition I49, M24 LT4): a tool says what it is NOW — `HeldToolDef.state?(ctx) → { enabled?, glyph?, label? }`
  (`HeldToolState`; `ctx` what a readout reads: `world`, `entity`, `props()`, the kind's desk state `local` — `HeldToolStateContext`):
  DISABLED (‹ back with no history), another glyph and label (↻ reload → ✕ stop while a page loads). It is read with the anchor, as the
  readout is — the pickup, a tool's act, every frame drawn in hand (a kind whose state moves with no frame asks `KindHost.redraw()`) —
  and surfaces on the bar's slots: `HeldSlot.enabled: false`, and `label`/`glyph` as said now. `ops.useHeldTool` does NOTHING for a
  tool said disabled — a slot's press, its keys (still the tool's: the keymap takes them) — asking the renderer through the pose seam
  (`HeldPoseSource.toolState`), or the tool's own `state` where no renderer answers. The React bar shows a disabled slot dim and
  `aria-disabled`. A `state` that throws is caught at the call and said once a tool — never a strike: the tool stands as declared.
- **The anchor's parts by name** (petition I36): `/desk` exports the selection's anchor (`SelectionAnchor`) and its parts as types —
  the hand `HeldAnchor` (`tools`, `active`, `landing`, `settled`, `travelMs?`, `readout?`), each bar slot `HeldSlot` (`id`, `label`,
  `kind?`, `hint?`, `glyph?`, `swatch?`, `enabled?` — I49) and a slot's `HeldGlyph` — so a host that draws the held bar itself types it by these names,
  never by `NonNullable<SelectionAnchor["held"]>` (which a rename passes without a word); the desk clock's `dts:check` imports them.
- **Menu acts**: `defineObject({ menu })` (core's `MenuActionDef`) — the anchor's `menu` carries a selection's shared acts
  (`withKindActs`), the React menu shows them first and runs `ops.runMenuAction`. THE WORDS (petition I60): while a part is written
  (the object its lease names, else core's `Editing`) and words are selected, `SelectionAnchor.words` (`WordsAnchor { box, entity,
  from, to, menu }`) carries the object's `on: "words"` acts as slots — `box` the lease's `rangeBox` through the camera, CSS px;
  absent while a press the editor claimed is down (`DeskEditor.pressing()`); every slot (`MenuSlot`, the selection's too) carries
  I61's `enabled` and `swatch`, I62's `choices`, and `pressed` as its kind's state says it now (true or false).
- **A menu act's state** (petition I61, held tools' I49 given to the selection menu's acts): an act says what it is NOW —
  `MenuActionDef.state?(ctx) → { enabled?, glyph?, label?, swatch? }` (`MenuActionState`; `ctx` the selected objects of the declaring
  type, `entities`, their `props(e)`, the world and the kind's desk state `local` — `MenuActionStateContext`): DISABLED, another glyph
  and label (a pane's Mute → Unmute), or a colour in place of its glyph (a phone's finish). It is read with the anchor, over the
  first declaring type's selected objects (the type whose declaration `menuActionsFor` keeps), and surfaces on the menu's slots:
  `MenuSlot.enabled: false`, `swatch`, and `label`/`glyph` as said now. `ops.runMenuAction` does NOTHING for a type whose act says
  it is disabled, reading the kind's desk state through the menu state seam (`stack.menuState`, `MenuStateSlot` — the desk layer
  fills it at mount, `deskLayer`'s context field `menuState`), or with none where no renderer answers. `readMenuActionState` keeps
  only what is well-formed. A `state` that throws is caught at the call and said once an act — never a strike: the act stands as
  declared. The React menu shows a disabled act dim and `aria-disabled`, and a swatch as a dot.
- **An act may be a choice** (petition I62 — a menu act, or a held tool's action): `choices?(ctx) → ActChoice[]`, read with the
  anchor as the state is (the menu act's `MenuActionStateContext`, the held tool's `HeldToolStateContext`), and carried on the slot
  as plain data: `MenuSlot.choices` / `HeldSlot.choices`. A choice is `{ id, label, hint?, swatch?, current?, group?, fields? }`;
  `fields` are the values it asks for before it acts (`ActChoiceField`: `{ id, label, kind: "number" | "text", value, min?, max?,
  step?, maxLength?, placeholder? }` — a pane's Custom: a width, a height, an agent). `readActChoices` keeps only what is
  well-formed (at most 64, unique ids, and a choice with a malformed field is dropped whole). The host takes one through
  `ops.runMenuAction(id, taken)` or `ops.useHeldTool(id, taken)` (`ActChoiceTaken`: `{ id, values? }`); core holds it to the act's
  choices NOW with `takenChoice` — the id among them, every value the one handed or the field's own, a number finite, within its
  bounds and on its step (counted from its `min`; a number handed as a field's text is read as one), a text within its length — and
  hands it to `run(api, taken)`; otherwise nothing runs. Run with no choice, the act does its
  plain op. The React menu lists a choice act's choices when it is pressed (the current one checked, a rule where the group changes)
  and takes a choice with its fields' values as they stand; it draws no fields — a host that draws its own bar does.
- **Tray entries and their chips** (design-017 §8, design-018 §6): `defineObject({ tray: { label, hang, category?, … } })` hangs a
  kind on the pegboard, and its `category` is its chip on the tray's bar — a plugin's string is its own chip, or joins a built-in's
  (`paper`, `surfaces`) or the example clock's (`things`) by naming it; none, and it is laid under All alone. The chips list what
  the CURRENT frame hangs (inside a container that takes none of a category there is no chip for it; a category left empty falls
  back to All).
- **Stills**: `handle.pinAsset(entity, asset)` — a kind's own asset (`ctx.asset`) in the shape the kind defines. And a kind
  author's PIXEL PROOF without a desk layer (petition I30): `createStill({ device, format, size, dpr, objects, theme?, palette?,
  camera?, stage, services? }) → Promise<Still { width, height, rgba, dispose() }>` draws ONE frame of a desk on YOUR device — Dawn in Node
  (`acquire({ gpu: create([]) })`, `acquire` from `/desk/engine`, `create` from the `webgpu` package) or a browser's — with no canvas.
  `format` is `rgba8unorm` or `bgra8unorm` (the bytes come back RGBA either way, rows top-down, tight, alpha as drawn); `size` is CSS
  px and the still `round(width × dpr) × round(height × dpr)`; `objects` are your object types (`defineObject`'s — each one's kind is
  compiled on the still's desk; a type with no desk kind throws); `theme` is `light` (the default) or `dark`; `palette` is what your
  kind's `theme()` reads (`STILL_PALETTE`, the desk's own tokens, when absent — extend it with your kind's roles); `camera` is ICE's
  (the world point at the top-left, the zoom) and, absent, puts the world's origin at the still's centre at zoom 1.
  `stage({ engine, world, pinAsset, pinFlux })` lays the still's world — `engine` is core's `createCanvasEngine({ widgets: objects })`
  with its document open: `engine.ops.spawnWidget(type, { x, y, w?, h?, props?, parent?, undoable: false })` (the TOP-LEFT, world
  units — a CSS px at zoom 1), `pinAsset(e, asset)` your kind's asset for the still (`ctx.asset` — pin anything time- or host-dependent:
  a still never reads a wall clock), `pinFlux(e, { lift })` a held lift. The desk's builder makes the frame from that world and it is
  read back. A still is its facts and its pins: your kind is handed no `local`, there are no marks, hand or tray, and the mat lies at
  rest, lit whole — unless you lend `services` (petition I35): the entries a desk layer lends (`service(TEXT_RASTER, raster)`, a
  picture decoder, your plugin's own keys); given (even `[]`), each kind is handed its DESK STATE as a layer hands it —
  `kind.local(host)` over the still's root pass, `host.use` your services and what each object's DOM half lends from them
  (`defineObject({ host: { lend } })`; a name lent twice rejects) — ticked once at the still's clock before the frame and released
  with the still, so your kind's WRITING shows as the product draws it. A kind whose desk state reads the WALL clock (the desk
  clock's `createClockLocal(() => Date.now())`) then draws the hour the still is drawn at, so a still that must hold still pins its
  asset (`stage.pinAsset` — the desk clock's `{ at }`), as the oracle does. ICE lends no text raster of its own in Node (the browser's
  `inkRaster` is a Canvas 2D): lend yours — a native canvas, or your test's fixed raster. The clock's still lends none and is
  unchanged. Everything made for it is released before the promise settles (the memory ledger at zero); a malformed option throws
  at the call, and the promise rejects when your kind is refused at create (the compiler's line in the reason), a GPU error is raised,
  your stage or your world half throws, or the device is lost. Stills on one device are drawn in turn. Hold `rgba` to a golden of your
  own (a sha-256 is Dawn's bytes on the host that blessed it): `examples/desk-clock/test/still.ts` (the stage) and
  `test/still.dawn.test.ts` (Dawn, the golden, the dials' pixels against the bare mat, the ledger) are the worked recipe — `pnpm still`.
- **Wakes — a desk at rest takes no step** (design-015 §2.4, design-016 K7a): the loop sleeps unless something is due, and a
  kind that does not say when it is due pays the whole desk's idle. `KindLocal.due(now)` — asked after each of the kind's ticks:
  `now` while a motion runs, a later time (a caret's blink, a layer let go), `Infinity` until a fact, an input or a wake moves
  it. **Absent while `tick` is declared, the kind is due EVERY frame and the desk never sleeps** — every frame ticks every kind
  and asks every driver; nothing is submitted, so no submit count shows it (the desk layer says it once a page on the console,
  naming the kind). `KindHost.wake()` — something landed outside a frame (a picture decoded, a tile printed, a detail
  fetched): the kind is ticked at the next frame and a sleeping loop wakes for it; never called, the arrival shows only when
  something else wakes the desk. `KindPass.idleAt(ms)` — when a layered pass's `idle(ms)` next lets a device target go (the
  tray's slots, K5a): absent, the release waits for a step taken anyway, so a desk asleep since the drawer shut keeps that
  memory. (`LendHost.wake`, above, is the same word for a lent service.)
- **A kind's logic: its desk state, drivers, or a behavior (D-K8b.1)** — design-015 §5.2 planned `behaviors: [noteTyping]` on core's
  `defineBehavior`; as built, the desk's hands-on logic is desk-local DRIVERS. A plugin kind uses the same three the built-ins use,
  each for its own kind of state (design-015's law: facts in the world, flux outside it):
  1. its **desk state** — `ObjectKind.local(host)` → `KindLocal` (`tick`, `due`, `landed`, `forget`) — for what it DRAWS from flux
     and WHEN the desk must wake for it: per desk, never in the document, never polled (`due` is the registered wake, K7a). The desk
     clock is this alone: its hands read the host's clock, `due` is the wall's next second (or minute) a drawn clock needs;
  2. **drivers** — `defineObject({ drivers })` → a `KindDriver` made per desk from `KindDriverHost`, ticked before the kinds' clocks
     — for what FOLLOWS INPUT on one desk (a pen, a carry, a leaf, a typing session): the hand onto the kind's flux, writing facts only
     through the document's doors at the gesture's end. Desk-local because that flux is per view (two desks on one document have two
     pens) and because a driver reads the builder (geometry as drawn, the hand), which core's systems never see. Its `idle()` says
     when there is nothing to follow — no object of ITS kind in hand, no gesture owed — and the host skips `follow`; one driver not
     idle keeps the desk stepping every frame, so a driver that follows whatever is in hand keeps a desk awake under ANY held object
     (petition I52: ICE's own three did, until `0.16.0`);
  3. **`defineBehavior`** — core's (design-009), passed through `defineObject({ behaviors })` as for any widget — for logic whose STATE
     IS A FACT the world must sync, undo or keep across views (`store: "durable"` data riding the object, `"runtime"` state every peer
     projects). Not for typing: a typing session's live text is flux written under the gesture's claim and committed whole at its end
     (design-015 §6.1, D2c) — a behavior's durable store would sync every keystroke — so `noteTyping` stays a driver, and the plan's
     `behaviors: [noteTyping]` is superseded. In short: drawn from time or a device → `local` with `due`; worked by hand → `drivers`;
     durable or peer-shared logic → `behaviors`.
- **When a kind breaks — contained per kind (petition I24)**: a plugin kind runs in the renderer's realm on the host's device, and its
  fault is its own — said once, drawn as missing, never the desk down. What its author can expect:
  1. **At create** — its pass is made beside every other kind's, each in an error scope of its own. If its `create` rejects (a WGSL
     that will not compile: the engine's `compile` throws) or raises a GPU error while it is made (a pipeline that fails validation),
     the kind is REFUSED: the rest of the desk boots, `status()` is `ready` with `faults: [{ kind, reason }]` — the compiler's first
     line in the reason — and the device's uncaptured-error handler never hears it (the desk is not `degraded` for it).
  2. **Per frame** — a throw out of its world half (`resolve`, `record` and what a remake asks with them — `face`, `frame`, `rung`,
     `landed` —, `chip`, `hit`, `lifted`, `veils`, its desk state's `tick` and `due`) is caught at the kind: a STRIKE, said on the
     console (`console.warn`: the call, the entity, the error) and never to the host; the frame goes on without that object (its
     record reset and made afresh next time; a `hit` that throws is a miss — the pick goes on to the object under it). The THIRD
     strike quarantines the kind (design-009 §16's ladder). What the selection's anchor asks of it — `open.readout` (I22),
     `open.swatches` and a held tool's `state` (I49) — is caught at the CALL, never a strike: no word, the slots without their
     swatches, or the tool as declared, said once a page (the
     anchor is read at the host's rate and only while the object is in hand, and it draws nothing of the desk).
  3. **Missing** — refused or quarantined, the kind is MISSING for the desk's life: nothing of it is called again; its passes are
     swapped out of every slot and their `dispose` called, its desk state's `dispose` called and let go (no tick, no `due`), its
     drivers parked, its raster asks dropped and charges forgotten — the memory ledger counts none of it. Its objects wear the desk's
     MISSING FACE — a faint hatched card the size of the object's box, square to the mat, no text, picked by its box as the object
     itself (selected, moved, deleted as any object), never opened. An object whose type has NO kind on this desk (a type no catalog
     here holds, or one declared without an `object`) wears the same face. Said ONCE: the status moves with the kind named
     (`onStatus`; a kind refused at the boot rides the boot's own `ready`) and one `console.error`; `due(now).kinds[kind]` is
     `KIND_MISSING`. A kind whose card material the flat card composes turns the card off when it is quarantined (each material kind
     then draws its own runs — the same pixels, more draws) until the desk is mounted again.
  Not caught, said plainly: a throw out of a kind's PASS per frame (`prepare`, `drawRange`, `aux`) is the frame's (the reflector's
  fault: that frame skipped), its mount-time calls (`theme`, `local`, the drivers' factory, a DOM half) are the mount's, and what
  core's ops ask of it at an act (`open.tool` at the pickup, a held tool's `run`) is the op's caller's. The
  worked broken kind is the clock's fault fixture (`examples/desk-clock`: `brokenClockKind`, `DeskClockBroken`, `DeskClockFaulty`).
- **A colour from a prop — never a strike (petition I32)**: `rgb(s)` and `cssColor(s)` (`@ice/desk`) read `#rrggbb`, `rgb(r g b / a)`
  and `rgba(r, g, b, a)`; a string they cannot parse — a name, `#rgb`, `hsl(…)`, a typo, no string at all — answers `MISSING_INK`
  (the missing face's ink by day, opaque; `rgb` its three channels) and is said ONCE a page on the console (`console.warn`, naming
  the string) — never a throw, so a kind that feeds a user's colour through it inside `record` or `resolve` draws that object in the
  desk's ink and is never struck for it. A kind that wants the throw asks `rgb(s, { strict: true })` (`ColourParse`); the engine
  parses its own colours and a host's palette (`themeFrom`) so — a malformed palette still throws at the call.

**The worked third-party kind (design-016 K8b)** — `examples/desk-clock` (`@ice-examples/desk-clock`, private, never published): an
analogue desk clock in a package of its own that imports ICE only as `@vibecook/ice`, `@vibecook/ice/desk`, `/desk/kit` and
`/desk/engine` — its own WGSL (`kitWgsl(["view", "portal", "sdf", "light"])`), its pass, durable props, a registered wake, a tray
entry, a menu act and held tools with their own glyphs, a word in hand (its time, I22), a chip, a round pick, a still's time through `pinAsset` — registered by
apps/desk beside the six (`c`, `s`) and drawn in the golden through the oracle's OPEN kind list (`createOracleDesk({ objects })`; a
scene's `objects: [{ type, x, y, props, asset }]`). Its walls: `test/imports.test.ts` and the cruiser rule
`examples-import-only-the-published-entries` (the published entries only, never `/desk/objects`), and `dts:check` — it compiles against
the umbrella's BUILT `.d.ts` (`skipLibCheck: false`) and every name it imports is declared there; `rig:clock` witnesses it live. Its
STILL (petition I30) is the first third-party still through the door: `test/still.ts` lays three dials through `createStill`, Dawn
draws them (`pnpm still`, in gate:landing after the oracle — not in `test`: CI runs no Dawn) and `test/still.golden.json` holds them, by
day and by night; `dts:check` compiles the still beside `src/`, and `test/held.types.ts` — the anchor's parts a host names (I36).

`Photo` is an image-backed canvas object, created by paste, drop, or host placement; it has no tray entry.
Images fill the sheet by default, including existing prints. The legacy saved `border` prop stays readable
but no longer controls presentation; a custom `photoKind({ law })` may set `law.border` for host styling.

**`@ice/objects`** is `@vibecook/ice/desk/objects` (design-016 K4b: the six reference kinds' own package, built on the three desk
entries alone, exactly as a plugin kind is): `Note`/`NOTE_TYPE`, `MiniMat`, `Notebook`, `Board`, `Calendar`, `Photo`,
`DESK_OBJECTS`; the kinds' programs and world halves (`paperKind`, `minimatKind`, `notebookKind`, `boardKind`, `calendarKind`,
`photoKind`, …, `DESK_KINDS`) and specs (`PAPER`, `MINIMAT`, `BOARD`, `BOOK`); their DOM halves' makers (`createNoteBody` —
the note's text part, `NOTE_BODY` —, `createCalendarInput` — `CALENDAR_LINE` —, `printRaster` — each object declares its own,
`defineObject({ host })`); the mini mat's act `VINYL_ACT`; the note's writing (petition I59 — a sheet takes the PEN's road where the host lends `HAND_FACES` and the face holds every
glyph: its glyph run in the kind's run store, read by `hand_ink` in the note's shader, written as it is typed and as words arrive;
else the RASTER's, and a still's pinned raster over both) and its MARKS (petition I60 — the note's `ink` cell, `NOTE_INK`, holds
`text`, `seeds` and `marks`; its typing, `createNoteTyping`, carries them and registers as a typing of another shape; its menu is
`inkActs`; its lease names the note and says where a range and the caret lie; its shader lays `ink_marks` beside `hand_ink` in
the paper's order, the selection's wash rewritten alone; `deskPalette`'s paper palette gains `highlighters` and `pencil`); their `shaderText` (theirs and the
kit's); the typing session, the strokes and pins; the engine preset `DESK_ENGINE` — `createCanvasEngine(DESK_ENGINE)`: the
objects, `deskSelect`/`DeskCanvas` (which places every object that provides `@ice/desk`'s `DESK_OBJECT` and names no type — the six declare it as a plugin kind does; K5b, K8a), the wheel zooming about the pointer, the scale-free zoom, the zoom-through — and the complete
default palette `deskPalette(name)`/`deskTheme(name)`, D7. Walls: `desk = core + kernel`; nobody imports desk but apps, the
objects and the umbrella; `desk-dom-free` (only `src/host/*` touches the DOM); the desk never imports the objects; the objects
import the desk's three entries and core/kernel alone, no kind another. Mount: `<Desk layer={deskLayer({ theme,
palette, objects: [...DESK_OBJECTS], text, docs, blobs })}>` (react) or `createDeskHost` (dom);
`apps/desk/src/App.tsx` is the worked example; `deskPalette`/`deskTheme` are the theme's default. The oracle
(`pnpm --filter @ice/objects oracle`, Dawn in Node — it draws the six kinds on the desk) and `apps/desk`'s rigs are the pixel
witnesses.

## @ice/devtools

`attachDevtools(engine, {container?, intervalMs?, keyOf?, cellInDoc?,
telemetry?, dock?, observer?, profiler?, presence?, describe?, gpu?})` → `{observer, profiler, lane, gpuFrame, detach}`.
strata's observer + profiler in one draggable dock (the GL metrics panel left at design-015 D5b), and since design-016 K2 the
WebGPU desk's `gpu` slot: `gpuFrame(frame, stats)` takes the structural mirrors `GpuPanelFrame`/`GpuPanelStats` of desk's
`GpuFrameReport`/`GpuProfileStats` and reports the host lanes `desk flush`/`encode`/`gpu`; `createGpuPanel` alone for a custom
shell (packages/devtools/README.md: opening it — `~` in apps/desk — and what each number means). Note: arming telemetry permanently arms reactive
stamping (+17–28% on write-heavy paths) — dev builds only.

## @ice/kernel

Pure math, no ECS/DOM: `screenToWorld/worldToScreen/zoomAtPoint/fitCamera` · `lookCamera` (`ops.lookAt`'s camera: a rect centred
in the viewport less an inset at a zoom policy, its pad screen px at every zoom — petition I58) · `clientToScreen/screenSizeOf` (a client point and a
container's size in screen space — its layout box, whatever transform draws it; petition I39) ·
`SpatialIndex` · `computeSnapGuides` · `portAnchor/wireCubic/distanceToCubic` · the easings · the
design-006 flight maths · `layout` (`insertSlot` — a drop consumed into a container; `packLayout`/`layerGraph` — Clean Up; `freeSlot(incumbents, size, { anchor, gutter, reach, view? })` → `{ x, y, where } | undefined`, petition I57 — one newcomer with no pointer: the nearest free slot to the anchored position by `insertSlot`'s law of the gutter, in view before out of it, none past the reach, exact, ties right-below-above-left; `resolveFreeSlot` is its reader over a world) · the pegboard tray's lattice law (`PEG_LATTICE`, `TrayHang`, `hangError`, `layTray`, `TRAY_SPACING` — its first line 2 pitches down, under the drawer's header and its fade (design-018 R4) — `trayScrollMax` — design-017 §8, K5a; `specimenFit` — a specimen's scale and its object's rect in its hang, K5b) · `atlas-pack` (parked). The island helpers, `zoom-bands`,
`eviction`, `surface-geometry` and `lift` left at design-015 D5b; `planeCssTransform` and
`tessellateCubic` at D7.
