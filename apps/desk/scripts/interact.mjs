// rig:interact — the prototype's grammar through a real Chrome, FROM THE WORLD (D2a-world; the
// prototype's test/harness/interact.mjs; the nesting — drop-into, ⌥ keeps, the vinyl key — since D2b).
// Page-level synthetic pointer and key events (CDP Input.* — nothing reaches the OS) on a desk of
// two notes and a mini mat spawned through `window.__desk`, the checks read off the WORLD and the
// builder's flux: a click selects a note and its ring springs to 1 without overshoot through
// intermediate frames; a hovered mini mat RISES (Q-j); a dragged note lifts while held, lands where
// it was let go with its Position committed in ONE undo step, and ⌘Z restores it; ⌫ fades the
// note out over 220 ms (a ghost, no entity) and the entity is gone — ⌘Z brings it back; shift-drag
// on the bare mat draws the marquee and selects both notes; ordinary wheel scrolling pans, pinch
// zooms by exp(−Δ · 0.01) about the pointer, a bare drag marquees, Space-drag pans; a click on the bare mat
// deselects. D4a (*Marks on the Mat*, the desk's chrome on the GPU): a selection wears BRACKETS (the marks pass) and its
// note no ring; the screen-space selection menu stands 10 px above them and steps aside during a drag, back 200 ms after;
// a note's menu offers its own PEN past the app's Send, the four in their colours, one taken in one undo step (petition I67);
// a snap lights the laser along the aligned edge; the vellum draws, touches, then folds onto the union; a taped note refuses
// a drag with a 2 px give (its Position never moves) and the vellum passes over it; ⌘⇧L tapes and lifts; inside a mini mat
// entered by a double-click, a selected note's brackets stand where the entered camera draws it.
// A click whose release shares its frame with a far move still selects its note, and nothing follows
// the cursor after (core's fold cut). The core follow-ups: a note dropped into the mini mat leaves the
// selection (nothing to nudge or delete in there); ⌥ at a drag's start leaves a copy even when the note
// goes in, one ⌘Z undoing both; a long-press hold on the drag's exit tick is the drag's (arbitration
// decides once per tick). And the desk's pick (petition I27): on a showcase of its own, a right-click's point — read as a host
// reads it, through `handle.pick` — names what a primary click there selects, at ten points, the note on top where two overlap.
// And a secondary button never acts (petition I28): there, a right-click selects nothing and opens no editor while the pick still
// names what is under it, and one on the bare mat still closes an open editor; a right drag on a note or the bare mat, a middle
// click and a middle drag on a note leave the still byte-identical. Exit 0 = every check passed.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { faultsOf, launchChrome, openTab, watchPage } from "./cdp.mjs";
import { decodePng } from "./png.mjs";
import { dblClick, watchdog } from "./timing.mjs";
import { kindsRig } from "./interact-kinds.mjs";

const here = import.meta.dirname;
const app = resolve(here, "..");
const repo = resolve(app, "../..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [resolve(here, "server.mjs"), repo, "0"], { stdio: ["ignore", "pipe", "inherit"] });
const PORT = await new Promise((r) => server.stdout.once("data", (b) => r(Number(String(b).match(/PORT (\d+)/)[1]))));
const chrome = await launchChrome({ headless: !process.env.DESK_HEADED });
let done = false;
async function cleanup() { if (done) return; done = true; try { await chrome.close(); } catch {} try { server.kill("SIGKILL"); } catch {} }
const kick = watchdog(300_000, cleanup);   // no row in 300 s: a hang (K-H — a slow host is not one)
let pass = 0;
let failN = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "PASS" : "FAIL"}  ${msg}`); ok ? pass++ : failN++; kick(); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

try {
  const tab = await openTab(chrome.port, `http://127.0.0.1:${PORT}/apps/desk/dist/rig.html`);
  const logs = [];
  await tab.send("Runtime.enable"); await tab.send("Log.enable"); await tab.send("Page.enable");
  watchPage(tab, logs);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 2, mobile: false });
  for (let i = 0; i < 200; i++) { await tab.send("Page.bringToFront"); if (await tab.evaluate("typeof window.__desk === 'object' && window.__desk.state.ready", { timeoutMs: 20000 })) break; await sleep(200); }
  await tab.send("Page.bringToFront");
  const q = (js) => tab.evaluate(js, { timeoutMs: 15000 });
  const settle = () => tab.evaluate("window.__desk.settle(4000)", { awaitPromise: true, timeoutMs: 15000 });
  const mouse = async (type, x, y, extra = {}) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
  const click = async (x, y, extra = {}) => { await mouse("mouseMoved", x, y, extra); await mouse("mousePressed", x, y, extra); await sleep(30); await mouse("mouseReleased", x, y, extra); };
  const key = async (k, code, vk, modifiers = 0) => { await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers }); await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers }); };
  const META = 4;
  const SHIFT = 8;
  const drag = async (from, to, extra = {}, steps = 8) => {
    await mouse("mouseMoved", from[0], from[1], extra); await mouse("mousePressed", from[0], from[1], extra);
    for (let i = 1; i <= steps; i++) { await mouse("mouseMoved", from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps, extra); await sleep(16); }
    await sleep(40);
    await mouse("mouseReleased", to[0], to[1], extra);
  };
  const entity = (id) => q(`window.__desk.entity(${id})`);
  const entities = () => q("window.__desk.entities()");

  // the desk: two notes and a mini mat at zoom 1, camera (0, 0) — screen = world; a still mat (no wind: the checks read numbers, not pixels)
  await q("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 }); window.__desk.ambient('still')");
  const a = await q("window.__desk.spawn('desk.note', { seed: 7 }, { x: 300, y: 250 })");
  const b = await q("window.__desk.spawn('desk.note', { seed: 11 }, { x: 900, y: 250 })");
  const m = await q("window.__desk.spawn('desk.minimat', { name: 'Inbox' }, { x: 600, y: 560 })");
  await settle();
  check((await entities()).length === 3, `the desk holds two notes and a mini mat (${(await entities()).map((e) => e.type).join(", ")})`);

  // --- 1. click note B → selected; the brackets lock on and the desk goes QUIET — the ring's spring is gone (D6; the kinds' own
  //     ring retired at D4a), so nothing rises for a selection and no spring keeps the desk live after it
  await click(900, 250);
  const trace = [];
  for (let t = 0; t <= 600; t += 100) { const s = await q(`({ ring: window.__desk.entity(${b})?.flux?.ring ?? -1, live: window.__desk.stats().live })`); trace.push(`${s.ring}/${s.live ? "live" : "quiet"}`); await sleep(100); }
  console.log(`-- select --\n  ring/live 0..600ms: ${trace.join("  ")}`);
  const selB = await entity(b);
  check(selB.selected && (await q("window.__desk.selection()")).length === 1, "a click selects the note (and only it)");
  const quiet = await q("({ live: window.__desk.stats().live, dirty: window.__desk.handle.dirty() })");
  check(trace.every((v) => v.startsWith("0/")) && !quiet.live && !quiet.dirty, `the ring reads 0 at every sample and 600 ms after the click the desk is quiet (live ${quiet.live}, dirty ${quiet.dirty}) — no spring for a retired ring`);
  const br1 = (await q("window.__desk.marks()"))?.objects ?? [];
  check(br1.length === 1 && br1[0].style === "brackets" && br1[0].t === 1 && br1[0].alpha === 1, `the selection's brackets are locked on (${br1.map((o) => `${o.style} t ${o.t} α ${o.alpha}`).join(", ")})`);

  // --- 2. hover the mini mat's face → it rises (Marks on the Mat Q-j); the notes never do
  await mouse("mouseMoved", 600, 560);
  await sleep(600);
  const hovered = await entity(m);
  check(hovered.flux.hover > 0.9 && hovered.geometry.lift > 1.9, `hovered, the mini mat rises (hover ${hovered.flux.hover.toFixed(2)}, lift ${hovered.geometry.lift.toFixed(2)} of 2)`);
  await mouse("mouseMoved", 300, 250);
  await sleep(600);
  check((await entity(m)).flux.hover === 0 && (await entity(a)).geometry.lift === 0, "off the mat it settles back; a hovered note does not rise");

  // --- 3. drag note A by (−60, −60): it lifts while held, lands where let go — ONE undo step — and ⌘Z restores it.
  //     The drag keeps the note's rect CLEAR of the mini mat (its top at y = 320): a release whose bounds overlap a
  //     container that accepts the type is CONSUMED into it (core's law, design-003 §5.5) — the mat's inside is D2b's.
  await mouse("mouseMoved", 300, 250); await mouse("mousePressed", 300, 250);
  for (let i = 1; i <= 6; i++) { await mouse("mouseMoved", 300 - 10 * i, 250 - 10 * i); await sleep(30); }
  await sleep(150);
  const held = await entity(a);
  await mouse("mouseReleased", 240, 190);
  await settle();
  const moved = await entity(a);
  check((await q("window.__desk.stats().active")) === 3, "the note stays a root member of the desk (not consumed by the mini mat)");
  check(held.grabbed && held.flux.lift > 0.2 && held.geometry.lift > 2, `held, the note lifts off the mat (lift ${held.flux.lift.toFixed(2)}, ${held.geometry.lift.toFixed(1)} units)`);
  // The landing is the HELD position exactly (the release commits where the hand was): the move's origin is the first
  // sample past core's drag slop (GESTURE_DEFAULTS.dragSlopPx = 10, claimed on the tick after the crossing), so how many
  // of the 6 samples the dead band eats is tick-quantised — one or two — and the exact landing is not this rig's to pin.
  check(near(moved.cx, held.cx) && near(moved.cy, held.cy) && !moved.grabbed && moved.flux.lift === 0, `let go, it lies exactly where it was held: (${moved.cx.toFixed(1)}, ${moved.cy.toFixed(1)}), settled (lift ${moved.flux.lift})`);
  check(moved.cx <= 270 && moved.cx >= 240 && near(300 - moved.cx, 250 - moved.cy), `it moved along the drag by ${(300 - moved.cx).toFixed(0)} of 60 (the slop ate ${((moved.cx - 240) / 10).toFixed(0)} sample${moved.cx - 240 === 10 ? "" : "s"})`);
  await key("z", "KeyZ", 90, META);
  await settle();
  const undone = await entity(a);
  check(near(undone.cx, 300) && near(undone.cy, 250), `⌘Z restores it in ONE step: (${undone.cx.toFixed(1)}, ${undone.cy.toFixed(1)})`);
  await key("z", "KeyZ", 90, META | SHIFT);
  await settle();
  const redone = await entity(a);
  check(near(redone.cx, moved.cx) && near(redone.cy, moved.cy), `⇧⌘Z redoes it exactly: (${redone.cx.toFixed(1)}, ${redone.cy.toFixed(1)})`);

  // --- 4. ⌫ deletes note A: the entity is gone at once, the ghost fades over 220 ms, then nothing; ⌘Z brings it back
  await click(redone.cx, redone.cy);
  check((await entity(a)).selected, "the moved note is selected by a click");
  // a tap WRITES (D2c, STICKY.md §4): the click put the pen on the note — ⌫ would erase a glyph. Escape puts the pen
  // down and keeps the selection; ⌫ on a selected, unfocused note deletes it (the prototype's grammar)
  await key("Escape", "Escape", 27);
  const before = (await entities()).length;
  await key("Backspace", "Backspace", 8);
  const ghosts = [];
  for (let t = 0; t <= 400; t += 50) { ghosts.push(await q("window.__desk.stats().ghosts")); await sleep(50); }
  const after = (await entities()).length;
  check(after === before - 1 && (await entity(a)) === null, `⌫ removes the entity (${before} → ${after})`);
  // the key lands on the next tick, so the first sample may still read 0; then ONE ghost for ~220 ms (≈ 3–5 samples at this
  // cadence), then none — never two, never a return
  const run = ghosts.join("");
  check(/^0?1{2,6}0+$/.test(run), `the ghost fades then is forgotten — one ghost over ~220 ms, then none (ghosts sampled over 400 ms: ${ghosts.join(" ")})`);
  await key("z", "KeyZ", 90, META);
  await settle();
  check((await entities()).length === before, `⌘Z brings the note back (${(await entities()).length})`);

  // --- 5. shift-drag on the bare mat: the vellum marquee gathers what it CROSSES (l3-marquee: the spatial index's
  //     intersection, a taped widget passed over) — both notes, not the mini mat below (its top at y = 320)
  await click(100, 700);   // the bare mat: deselect
  await drag([100, 60], [1050, 300], { modifiers: SHIFT }, 10);
  await sleep(200);
  const sel = await q("window.__desk.entities().filter((e) => e.selected).map((e) => e.type)");
  check(sel.length === 2 && sel.every((t) => t === "desk.note"), `shift-drag marquee selects the two notes (${sel.join(", ")})`);

  // --- 6. native scroll pans; Ctrl-wheel represents a trackpad pinch. CDP wheel deltas arrive divided by dpr.
  await q("window.__wheels = []; addEventListener('wheel', (e) => window.__wheels.push(e.deltaY), { capture: true, passive: true })");
  const beforeScroll = await q("window.__desk.camera()");
  await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 600, y: 400, deltaX: 0, deltaY: -120 });
  await sleep(250);
  const scrollDelta = await q("window.__wheels.reduce((sum, dy) => sum + dy, 0)");
  const cam0 = await q("window.__desk.camera()");
  check(scrollDelta < 0 && near(cam0.zoom, beforeScroll.zoom) && near(cam0.x, beforeScroll.x) && near(cam0.y - beforeScroll.y, scrollDelta / beforeScroll.zoom, 1e-4), "ordinary wheel scrolling pans by its native delta and preserves zoom");
  await q("window.__wheels = []");
  const under0 = { x: cam0.x + 600 / cam0.zoom, y: cam0.y + 400 / cam0.zoom };
  await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 600, y: 400, deltaX: 0, deltaY: -24, modifiers: 2 });
  await sleep(250);
  const wheels = await q("window.__wheels");
  const dY = wheels.reduce((acc, v) => acc + v, 0);
  const cam1 = await q("window.__desk.camera()");
  const under1 = { x: cam1.x + 600 / cam1.zoom, y: cam1.y + 400 / cam1.zoom };
  check(wheels.length >= 1 && dY < 0 && near(cam1.zoom, cam0.zoom * Math.exp(-dY * 0.01), 1e-4), `a pinch the page received as Δy ${dY} zooms ×${(cam1.zoom / cam0.zoom).toFixed(4)} = exp(${(-dY * 0.01).toFixed(4)})`);
  check(near(under1.x, under0.x, 1e-3) && near(under1.y, under0.y, 1e-3), `about the pointer: the world point under it stayed (${under1.x.toFixed(2)}, ${under1.y.toFixed(2)})`);

  // --- 7. a primary drag marquees; Space-drag explicitly pans against the finger by Δ/zoom.
  const cam2 = await q("window.__desk.camera()");
  await drag([100, 700], [150, 740], {}, 8);
  await sleep(200);
  const afterMarquee = await q("window.__desk.camera()");
  check(near(afterMarquee.x, cam2.x) && near(afterMarquee.y, cam2.y) && near(afterMarquee.zoom, cam2.zoom), "a primary drag on empty canvas leaves the camera fixed");
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await drag([100, 700], [150, 740], {}, 8);
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await sleep(200);
  const cam3 = await q("window.__desk.camera()");
  const dx = (cam3.x - cam2.x) * cam2.zoom;
  const dy = (cam3.y - cam2.y) * cam2.zoom;
  check(dx < 0 && dy < 0 && near(dx / dy, 50 / 40, 0.02) && -dx <= 50 && -dx >= 50 * 0.5, `Space-drag pans against the finger: ${(-dx).toFixed(1)} of 50 px by ${(-dy).toFixed(1)} of 40 (ratio ${(dx / dy).toFixed(3)})`);
  check(near(cam3.zoom, cam2.zoom), "a pan keeps the zoom");

  // --- 8. a click on the bare mat deselects
  await click(100, 700);
  await sleep(150);
  check((await q("window.__desk.selection()")).length === 0, "a click on the bare mat deselects");

  // ================================================================ D4a — the marks and the menu
  const marks = () => q("window.__desk.marks()");
  /** A click on the bare mat, clear of any tap window on either side: the selection is empty after it. */
  const deselect = async () => { await sleep(250); await click(100, 700); await settle(); await sleep(250); };
  const menuState = () => q(`(() => { const m = document.querySelector("[data-ice-selection-menu]"); if (!m) return null; const b = m.firstElementChild.getBoundingClientRect(); return { away: m.dataset.away, visible: m.dataset.visible, opacity: Number(getComputedStyle(m).opacity), bar: { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom } }; })()`);
  await q("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 })");
  await settle();
  const B0 = await entity(b);

  // --- 10. a selection wears BRACKETS — the marks pass's — and the note draws no ring of its own. The tap also puts the pen on the
  //     note (D2c): while it is being written the menu steps aside and the brackets stay; Escape puts the pen down, the menu returns
  await click(B0.cx, B0.cy);
  await settle();
  await sleep(200);
  const writing10 = await marks();
  const menuWriting = await menuState();
  check((await q("window.__desk.anchor()")).editing === true && (writing10?.objects ?? []).some((o) => o.style === "brackets" && o.alpha === 1) && menuWriting.away === "true", `while the note is being written the brackets stay on it and the menu steps aside (away ${menuWriting.away})`);
  await key("Escape", "Escape", 27);
  await settle();
  const m10 = await marks();
  const br = m10?.objects ?? [];
  check(br.length === 1 && br[0].style === "brackets" && br[0].t === 1 && br[0].alpha === 1, `the selected note wears brackets, locked on (${br.map((o) => `${o.style} t ${o.t} α ${o.alpha}`).join(", ")})`);
  check((await entity(b)).geometry.ring === 0 && m10.union === null, "and no ring: its kind is handed 0 (the kinds' own ring retired)");

  // --- 11. the menu: 10 px above the brackets, centred on them, in screen space (back 200 ms after the pen went down, 180 ms in)
  await sleep(500);
  const anchor11 = await q("window.__desk.anchor()");
  const menu11 = await menuState();
  const cx11 = (anchor11.box.x0 + anchor11.box.x1) / 2;
  check(menu11 !== null && menu11.visible === "true" && menu11.opacity === 1, `the selection menu shows (opacity ${menu11?.opacity})`);
  check(near(menu11.bar.y1, anchor11.box.y0 - 10, 1.01) && near((menu11.bar.x0 + menu11.bar.x1) / 2, cx11, 1.01), `it stands 10 px above the brackets, centred: its foot at ${menu11.bar.y1.toFixed(1)} vs ${(anchor11.box.y0 - 10).toFixed(1)}, its middle ${((menu11.bar.x0 + menu11.bar.x1) / 2).toFixed(1)} vs ${cx11.toFixed(1)}`);
  // the kind's own acts stand first among the main ones (K8a), and a note has one on the selection: its PEN (petition I67) — its words'
  // acts are the words' row's, never this one's
  const acts11 = await q(`[...document.querySelectorAll("[data-ice-selection-menu] [data-act]")].map((b) => b.dataset.act)`);
  check(acts11.join() === "send,kind.pen,duplicate,tape,more,delete", `its acts: the app's Send first, then the note's own Pen, Duplicate · Tape · More, Delete last (${acts11.join(" · ")})`);

  // --- 11b. THE NOTE'S PEN (petition I67): its press lists the desk's four, each in a colour of its own, the one the note is written in
  //     marked; one taken writes the note in it — in ONE undo step, the selection kept — and ⌘Z gives the old one back
  const penOf = async () => (await entity(b)).props.pen;
  const pens = () => q(`[...document.querySelectorAll('[data-ice-selection-menu] [data-choices="pen"] [data-choice]')].map((el) => ({ id: el.dataset.choice, marked: el.getAttribute("aria-checked") === "true", colour: el.querySelector("i")?.style.background ?? "" }))`);
  const pen0 = await penOf();
  await q(`document.querySelector('[data-ice-selection-menu] [data-act="kind.pen"]').click()`);
  await sleep(100);
  const pens0 = await pens();
  const colours = new Set(pens0.map((p) => p.colour));
  check(pens0.map((p) => p.id).join() === "felt,ball,fountain,red" && pens0.filter((p) => p.marked).map((p) => p.id).join() === pen0 && colours.size === 4 && !colours.has(""), `the Pen lists the desk's four, each in its colour, the note's own marked: ${pens0.map((p) => `${p.id}${p.marked ? " ✓" : ""} ${p.colour || "no colour"}`).join(" · ")} (the note's: ${pen0})`);
  await q(`document.querySelector('[data-ice-selection-menu] [data-choices="pen"] [data-choice="red"]').click()`);
  await sleep(100);   // the act's transaction lands at the next sync
  await settle();
  const pen1 = await penOf();
  const kept11 = (await q("window.__desk.selection()")).join() === String(b) && (await pens()).length === 0;
  await key("z", "KeyZ", 90, META);
  await sleep(100);
  await settle();
  const pen2 = await penOf();
  check(pen0 === "fountain" && pen1 === "red" && kept11 && pen2 === pen0, `red taken: ${pen0} → ${pen1}, the list closed and the note still selected (${kept11}); one ⌘Z gives ${pen2} back`);

  // --- 12. a drag: the menu steps aside at once and returns 200 ms after the hand lets go (80 px straight up — a note let go
  //     overlapping the mini mat below (its top at y 320) would be CONSUMED into it, core's law)
  await mouse("mouseMoved", B0.cx, B0.cy); await mouse("mousePressed", B0.cx, B0.cy);
  for (let i = 1; i <= 5; i++) { await mouse("mouseMoved", B0.cx, B0.cy - 16 * i); await sleep(30); }
  await sleep(160);
  const during = await menuState();
  await mouse("mouseReleased", B0.cx, B0.cy - 80);
  await sleep(120);
  const justAfter = await menuState();
  await sleep(400);
  const back = await menuState();
  check(during.away === "true" && during.opacity < 0.05, `during the drag it stepped aside (away, opacity ${during.opacity.toFixed(2)})`);
  check(justAfter.away === "true" && back.away === "false" && back.opacity === 1, `back 200 ms after the release (120 ms after: away ${justAfter.away}; 520 ms after: opacity ${back.opacity})`);
  await key("z", "KeyZ", 90, META);
  await settle();

  // --- 13. a snap lights the laser: note B dragged up past note A's top edge — while held it snaps onto it and the guide shows
  // note A's id: ⌘Z brought it back in section 4 as a NEW entity (the undo respawns it), so it is looked up again
  const A13 = (await entities()).find((e) => e.type === "desk.note" && e.id !== b);
  const B13 = await entity(b);
  await deselect();
  await mouse("mouseMoved", B13.cx, B13.cy); await mouse("mousePressed", B13.cx, B13.cy);
  let lit = null;
  const trace13 = [];
  const reach = B13.y - A13.y;   // how far up B's top must go to meet A's
  // PACED BY THE DESK (K-H): the rows went red on MAIN at load ≥ 190 (2 of 3) with no guide met at all — the loop's 2 px steps, 60 ms
  // of wall time apart, took the drag's 10 px slop over several SLOW frames, and the desk's clamped clock passed the 500 ms long
  // press first: B never moved (reproduced under DESK_CPU_THROTTLE=6, 3 of 3). So the first move crosses the slop at once (at 12 px,
  // where the 2 px steps crossed it: B's lag and the geometry after are the same), and every step waits in the page until the desk
  // has taken that move — its pointer at the point — then reads the marks it drew and B's place TOGETHER (one frame's state, never
  // two round trips a frame apart); 3 s without the move taken: read what stands
  for (let d = 12; d <= reach + 30; d += 2) {
    await mouse("mouseMoved", B13.cx, B13.cy - d);
    const { mk, now } = await q(`new Promise((r) => { const D = window.__desk; const t0 = performance.now(); const f = () => { const p = D.pointer(); if ((p !== null && Math.abs(p.y - ${B13.cy - d}) < 0.5) || performance.now() - t0 > 3000) r({ mk: D.marks(), now: D.entity(${b}) }); else requestAnimationFrame(f); }; f(); })`);
    const guide = (mk?.guides ?? []).find((g) => g.axis === "y" && near(g.at, A13.y, 0.51));
    trace13.push(`${d}:${now.y}/${(mk?.guides ?? []).map((g) => g.at).join("+")}`);
    if (guide && near(now.y, A13.y, 1e-6)) { lit = { guide, y: now.y, strike: mk.strike }; break; }
  }
  await mouse("mouseReleased", B13.cx, B13.cy - reach);
  await settle();
  if (lit === null) console.log(`   (trace13) ${trace13.join(" ")}`);
  check(lit !== null, `a snap onto A's top edge lights the laser there (${lit ? `guide y ${lit.guide.at.toFixed(1)}, span ${lit.guide.span.map((v) => v.toFixed(0)).join("–")}, strike ${lit.strike.toFixed(2)}` : "no guide met while held"})`);
  check(lit !== null && lit.guide.span[0] < Math.min(A13.x, B13.x) && lit.guide.span[1] > Math.max(A13.x + A13.w, B13.x + B13.w), "bright over both notes and past them");
  check(((await marks())?.guides ?? []).length === 0, "let go, the laser is gone");
  await key("z", "KeyZ", 90, META);
  await settle();

  // --- 14. the vellum: drawn while the shift-drag runs, what it touches ticked, the count by the cursor — then it folds onto the union
  await deselect();
  await mouse("mouseMoved", 60, 40, { modifiers: SHIFT }); await mouse("mousePressed", 60, 40, { modifiers: SHIFT });
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 60 + 99 * i, 40 + 26 * i, { modifiers: SHIFT }); await sleep(25); }
  await sleep(120);
  const drawing = await marks();
  await mouse("mouseReleased", 1050, 300, { modifiers: SHIFT });
  await sleep(40);
  const folding = await marks();
  await settle();
  const gathered = await marks();
  check(drawing?.marquee !== null && drawing.marquee.count === 2 && drawing.objects.filter((o) => o.style === "member").length === 2, `mid-drag the vellum is drawn, touching two notes, their ticks shown and "${drawing?.marquee?.count}" by the cursor`);
  // the fold starts from the vellum as last DRAWN and eases onto the union: its first frames lie between the two, off the union
  const v = drawing?.marquee?.rect;
  const u0 = folding?.union?.box;
  const u1 = gathered?.union?.box;
  const between = (f, a0, a1) => f >= Math.min(a0, a1) - 1 && f <= Math.max(a0, a1) + 1;
  const vx0 = v ? Math.min(v.x0, v.x1) : 0;
  const vx1 = v ? Math.max(v.x0, v.x1) : 0;
  const folds = v !== undefined && u0 !== undefined && u1 !== undefined && between(u0.x0, vx0, u1.x0) && between(u0.x1, vx1, u1.x1) && Math.abs(u0.x0 - u1.x0) + Math.abs(u0.x1 - u1.x1) > 2;
  check(folds, `released, it folds: the union's first frame [${u0 ? `${u0.x0.toFixed(0)}, ${u0.x1.toFixed(0)}` : "–"}] lies between the vellum [${vx0.toFixed(0)}, ${vx1.toFixed(0)}] and the union it lands on [${u1 ? `${u1.x0.toFixed(0)}, ${u1.x1.toFixed(0)}` : "–"}]`);

  // --- 15. the tape: ⌘⇧L tapes B; a drag on it gives 2 px and it never moves; the vellum passes over it; ⌘⇧L lifts it
  await deselect();
  const B15 = await entity(b);
  await click(B15.cx, B15.cy);
  await settle();   // the tap's selection lands on the next tick: the key must find it
  await key("Escape", "Escape", 27);   // the tap put the pen on the note (D2c): put it down, or the keys are the editor's
  await settle();
  await key("L", "KeyL", 76, META | SHIFT);
  await sleep(100);   // the tape's transaction lands at the next sync — a settle before it would find the desk quiet too early
  await settle();
  const taped15 = (await marks())?.tape ?? [];
  check((await entity(b)).locked && taped15.length === 1 && taped15[0].press[0] === 1 && taped15[0].press[1] === 1, `⌘⇧L tapes the note: Locked, its tape pressed down (the layout lays it as two strips) — ${JSON.stringify(taped15.map((t) => t.press))}`);
  await mouse("mouseMoved", B15.cx, B15.cy); await mouse("mousePressed", B15.cx, B15.cy);
  const gives = [];
  for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", B15.cx + 10 * i, B15.cy); gives.push((await entity(b)).geometry.centre[0] - B15.cx); await sleep(20); }
  await mouse("mouseReleased", B15.cx + 80, B15.cy);
  await settle();
  await sleep(200);
  const after15 = await entity(b);
  const peakGive = Math.max(...gives.map(Math.abs));
  check(near(after15.cx, B15.cx) && near(after15.cy, B15.cy) && after15.geometry.centre[0] === B15.cx, `it refuses the drag: its Position never moved (${after15.cx.toFixed(1)}, ${after15.cy.toFixed(1)})`);
  check(peakGive > 0.5 && peakGive <= 2.2 + 1e-9, `with a give: it shivered up to ${peakGive.toFixed(2)} px and settled (${gives.map((g) => g.toFixed(1)).join(" ")})`);
  await deselect();
  await drag([60, 40], [1050, 300], { modifiers: SHIFT }, 10);
  await sleep(200);
  const picked = await q("window.__desk.selection()");
  check(!picked.includes(b) && picked.includes(A13.id), `the vellum passes over the tape: it gathered A, not B (${picked.length} selected)`);
  await deselect();
  await click(B15.cx, B15.cy);
  await settle();
  await key("Escape", "Escape", 27);
  await settle();
  await key("L", "KeyL", 76, META | SHIFT);
  await sleep(100);   // the tape's transaction lands at the next sync — a settle before it would find the desk quiet too early
  await settle();
  const lifted = await entity(b);
  const tapeLeft = ((await marks())?.tape ?? []).length;
  check(!lifted.locked && tapeLeft === 0, `⌘⇧L lifts the tape (locked ${lifted.locked}, tape left ${tapeLeft}, selection ${JSON.stringify(await q("window.__desk.selection()"))} b ${b})`);
  await click(100, 700);

  // D2b's nesting rows run after D4a's: the drop-into below takes note B into the mini mat, and D4a's rows above hold B on
  // the root desk (each of them leaves it where it lay, untaped, the selection empty)
  // --- 8b. DROP-INTO (D2b, design-015 §9, MINIMAT.md §3): a note let go with its centre over the mini mat's FACE goes into its
  //     desk at the point where it lay, in the inside's own units — through the face's embedding M, so it takes the inside's scale.
  //     The note trails the pointer by the slop-eaten sample; the check reads the live centre just before the release. The camera
  //     is put back to (0, 0, 1) first — the wheel and the pan above moved it, and these drags are stated in screen = world.
  await q("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 })");
  await settle();
  const M = (await q(`window.__desk.navFace(${m})`)).affine;
  await mouse("mouseMoved", 900, 250); await mouse("mousePressed", 900, 250);
  for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", 900 - (300 * i) / 8, 250 + (310 * i) / 8); await sleep(16); }
  await sleep(40);
  const liveB = await entity(b);
  await mouse("mouseReleased", 600, 560);
  await settle();
  const dropped = await entity(b);
  check(dropped.parent === m && !dropped.active && (await q("window.__desk.stats().active")) === 2, `the note left the desk and lies inside the mini mat (parent = the mat, ${await q("window.__desk.stats().active")} root objects)`);
  check(near(dropped.cx, (liveB.cx - M.ox) / M.s, 1e-6) && near(dropped.cy, (liveB.cy - M.oy) / M.s, 1e-6) && dropped.w === 200, `where it was let go, in the inside's own units: (${dropped.cx.toFixed(1)}, ${dropped.cy.toFixed(1)}) = (n − M.o) / M.s at scale ${M.s.toFixed(3)}, its size kept`);
  // It left the frame, so it left the selection (core, 2026-09-26: `Selected ⇒ Active`). The grab had selected it; before the fix
  // it stayed selected inside the mat — no brackets, no menu — and an arrow key nudged it there, unseen. ⌫ deletes nothing either.
  const selDropped = await q("window.__desk.selection()");
  const inside0 = (await entities()).filter((e) => e.parent === m).length;
  await key("ArrowRight", "ArrowRight", 39);
  await sleep(150);
  const nudged = await entity(b);
  await key("Backspace", "Backspace", 8);
  await sleep(150);
  const inside1 = (await entities()).filter((e) => e.parent === m).length;
  check(selDropped.length === 0 && !dropped.selected, `the drop leaves nothing selected — the note inside is no member of this frame (selection [${selDropped.join(", ")}])`);
  check(nudged !== null && nudged.x === dropped.x && nudged.y === dropped.y, `an arrow key nudges nothing inside the mat (the note at (${nudged?.x.toFixed(1)}, ${nudged?.y.toFixed(1)}))`);
  check(inside1 === inside0 && (await entity(b))?.parent === m, `⌫ deletes nothing inside it (${inside0} → ${inside1})`);
  // ⌥ held at the release keeps a note on this desk, over the face
  const c = await q("window.__desk.spawn('desk.note', { seed: 3 }, { x: 1000, y: 650 })");
  await settle();
  await drag([1000, 650], [600, 560], { modifiers: 1 }, 8);   // ⌥
  await settle();
  const kept = await entity(c);
  check(kept.parent !== m && kept.active && kept.cx > 312 && kept.cx < 888, `with ⌥ held the note stays on the desk, over the face (${kept.cx.toFixed(0)}, ${kept.cy.toFixed(0)})`);
  // ⌥ at the drag's START, let go of before the drop, leaves a copy where the note lay AND sends the note in — one transaction,
  // one ⌘Z undoes both (D4a × D2b, the recorded design; core 2026-09-26: the consume path honours `LeavesCopy`). Then a second
  // ⌘Z takes the spawn back, so the desk is as the rows above left it.
  const d = await q("window.__desk.spawn('desk.note', { seed: 5 }, { x: 1000, y: 650 })");
  await settle();
  const before8 = new Set((await entities()).map((e) => e.id));
  await mouse("mouseMoved", 1000, 650); await mouse("mousePressed", 1000, 650, { modifiers: 1 });
  for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", 1000 - (400 * i) / 8, 650 - (90 * i) / 8, i <= 2 ? { modifiers: 1 } : {}); await sleep(16); }
  await sleep(40);
  await mouse("mouseReleased", 600, 560);
  await settle();
  const sent = await entity(d);
  const copies8 = (await entities()).filter((e) => !before8.has(e.id));
  const copy8 = copies8[0];
  check(sent.parent === m && copies8.length === 1 && copy8.parent !== m && copy8.active && near(copy8.cx, 1000) && near(copy8.cy, 650), `⌥ at the drag's start, let go of before the drop: the note went into the mat (parent ${sent.parent === m ? "the mat" : sent.parent}) and a copy stays where it lay (${copy8 ? `${copy8.cx.toFixed(1)}, ${copy8.cy.toFixed(1)}` : "none"})`);
  await key("z", "KeyZ", 90, META);
  await settle();
  const back8 = await entity(d);
  const left8 = (await entities()).filter((e) => !before8.has(e.id)).length;
  check(left8 === 0 && back8.parent !== m && back8.active && near(back8.cx, 1000) && near(back8.cy, 650), `one ⌘Z undoes both: no copy left (${left8}), the note back on the desk where it lay (${back8.cx.toFixed(1)}, ${back8.cy.toFixed(1)})`);
  await key("z", "KeyZ", 90, META);
  await settle();

  // --- 8c. `t` gives the selected mini mat the next vinyl (its inside is that vinyl too)
  await click(600, 336);   // the mat's top border: the frame part selects it
  await sleep(100);
  const t0 = (await entity(m)).props.vinyl;
  await key("t", "KeyT", 84); await sleep(100);
  const t1 = (await entity(m)).props.vinyl;
  await key("t", "KeyT", 84); await sleep(100);
  const t2 = (await entity(m)).props.vinyl;
  check((await entity(m)).selected && t0 === "sage" && t1 === "slate" && t2 === "charcoal", `t: ${t0} → ${t1} → ${t2}`);
  await click(100, 700);   // deselect

  // --- 8d. INSIDE an entered mini mat (D4a over D2b): a real double-click on the mat's face flies into it; a tap on the note inside
  //     (B, dropped in at 8b) selects it, and its BRACKETS stand where the ENTERED camera draws it — the marks are the root slot's,
  //     and once entered the root slot IS the mat's inside, its members under the entered camera; the menu's anchor goes with them.
  //     Then back out: Escape puts the pen down, a second leaves the frame.
  const dbl = (x, y) => dblClick(tab, x, y, { move: false });   // the four events as one batch (K-H — timing.mjs)
  const land = async () => { for (let w = 0; w < 4000; w += 50) { await sleep(50); if (!(await q("window.__desk.flight()"))) return true; } return false; };
  await sleep(250);   // clear of the deselect's tap window
  await mouse("mouseMoved", 400, 700);
  await dbl(400, 700);   // the mat's face, clear of the note kept over it (8b) and of B's chip
  await sleep(40);
  const flight8 = await q("window.__desk.flight()");
  await land();
  await settle();
  // Move the entered camera off its 1:1 arrival by a pinch about a point off the note.
  await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 500, y: 330, deltaX: 0, deltaY: -40, modifiers: 2 });
  await sleep(250);
  await settle();
  const camClick = await q("window.__desk.camera()");
  const Bin = await entity(b);
  await click((Bin.cx - camClick.x) * camClick.zoom, (Bin.cy - camClick.y) * camClick.zoom);
  // SETTLED, then ONE frame's state (K-H): the camera, the note's geometry, the marks it wears, the menu's anchor, the depth — read in
  // one evaluate, where they were six round trips after a settle that may give up (4 s) with the wheel's zoom still easing: red at
  // load 250 in the proof's first gate, the brackets measured against a camera read before they were drawn
  for (let i = 0; i < 8 && !(await settle()).settled; i++);
  const st8 = await q(`(() => { const d = window.__desk; const e = d.entity(${b}); return { cam: d.camera(), g: e.geometry, selected: e.selected, marks: d.marks(), anchor: d.anchor().box, depth: d.depth() }; })()`);
  const camIn = st8.cam;
  const G8 = st8.g;
  const z8 = camIn.zoom;
  const want8 = { cx: (G8.centre[0] - camIn.x) * z8, cy: (G8.centre[1] - camIn.y) * z8, hx: G8.half[0] * z8, hy: G8.half[1] * z8, angle: G8.angle };
  const got8 = st8.marks?.objects ?? [];
  const f8 = got8[0]?.frame;
  const a8 = st8.anchor;
  const ex8 = want8.hx * Math.abs(Math.cos(want8.angle)) + want8.hy * Math.abs(Math.sin(want8.angle)) + 6;
  const ey8 = want8.hx * Math.abs(Math.sin(want8.angle)) + want8.hy * Math.abs(Math.cos(want8.angle)) + 6;
  const on8 = f8 !== undefined && near(f8.cx, want8.cx) && near(f8.cy, want8.cy) && near(f8.hx, want8.hx) && near(f8.hy, want8.hy) && near(f8.angle, want8.angle);
  const box8 = a8 !== null && near(a8.x0, want8.cx - ex8) && near(a8.y0, want8.cy - ey8) && near(a8.x1, want8.cx + ex8) && near(a8.y1, want8.cy + ey8);
  const depth8 = st8.depth;
  check(flight8?.kind === "enter" && depth8 === 1 && st8.selected && got8.length === 1 && got8[0].style === "brackets" && on8 && box8, `entered by a double-click (depth ${depth8}), the note inside wears its brackets where the entered camera draws it — (${f8?.cx.toFixed(1)}, ${f8?.cy.toFixed(1)}) ±(${f8?.hx.toFixed(1)}, ${f8?.hy.toFixed(1)}) turned ${f8?.angle.toFixed(4)}, its sheet's (${want8.cx.toFixed(1)}, ${want8.cy.toFixed(1)}) at zoom ${z8.toFixed(3)} — and the menu's anchor 6 px around them`);
  await key("Escape", "Escape", 27);   // the tap put the pen on the note (D2c): down
  await settle();
  await key("Escape", "Escape", 27);   // no gesture to cancel: Escape leaves the frame (D2b)
  await land();
  await settle();

  // --- 8e. a click whose release shares its frame with a FAR move (core, 2026-09-26): mousePressed, mouseReleased and a
  //     mouseMoved ~1000 px off go out back to back — sent without awaiting one another, no frame wait — so they fold into one
  //     or two engine ticks; then the shape it was found in: the press stepped alone (its recognizers are in flight), the release
  //     and the move together. Either way the click selects the note, nothing is captured, and the note stays put while the
  //     cursor wanders on. Before core's fold cut the release was judged at the MOVE's point: all in one tick, the click picked the
  //     bare mat and never selected; the release with the move, the drag went Active on the note and it followed the cursor (a
  //     ghost drag). The moves carry no button, as a hand's do. The note is the first one where 3 left it — looked up, as ⌘Z in 4
  //     brought it back as a new entity (B is inside the mat, C over its face). Each step waits on the WORLD, not a clock — no
  //     gesture in flight before the press, the press's recognizers live before the release (shape two), the wander's last point
  //     on the pointer before the checks — and the waits are a check of their own: on the old source a step EARLIER tripped the
  //     same defect (8c's click, then the far move to the note) and left a gesture in flight, which a timed row would misread.
  const inFlight = () => q("window.__desk.engine.engine.frame.settling().includes('gestures')");
  const until = async (fn) => { for (let i = 0; i < 400; i++) { if (await fn()) return true; await sleep(5); } return false; };
  const foldedClick = async (label, pressAlone) => {
    const n0 = (await entities()).find((e) => e.type === "desk.note" && e.active && e.id !== c);
    await mouse("mouseMoved", n0.cx, n0.cy, { button: "none" });
    const idle = await until(async () => !(await inFlight()));
    const press = mouse("mousePressed", n0.cx, n0.cy);
    let alone = true;
    if (pressAlone) { await press; alone = await until(inFlight); }
    await Promise.all([press, mouse("mouseReleased", n0.cx, n0.cy), mouse("mouseMoved", 1100, 700, { button: "none" })]);
    for (const [x, y] of [[1040, 730], [1150, 660], [980, 760]]) { await sleep(40); await mouse("mouseMoved", x, y, { button: "none" }); }
    const landed = await until(async () => { const p = await q("window.__desk.pointer()"); return p !== null && near(p.x, 980, 0.5) && near(p.y, 760, 0.5); });
    await sleep(100);
    const n1 = await entity(n0.id);
    const live = await inFlight();
    check(idle && alone && landed, `${label}: the shape held (idle before the press ${idle}${pressAlone ? `, the press stepped alone ${alone}` : ""}, the wander landed ${landed})`);
    check(n1.selected && (await q("window.__desk.selection()")).length === 1, `${label}: the click still selects the note (and only it)`);
    check(!n1.grabbed && !live && near(n1.cx, n0.cx) && near(n1.cy, n0.cy), `${label}: nothing is captured, the note stays put while the cursor wanders — (${n1.cx.toFixed(1)}, ${n1.cy.toFixed(1)}), grabbed ${n1.grabbed}, a gesture in flight ${live}`);
    await key("Escape", "Escape", 27);   // the tap put the pen on the note: put it down,
    await click(100, 700);               // and deselect, as 8c left the desk
  };
  await foldedClick("press, release and a far move back to back", false);
  await foldedClick("the press stepped alone, then the release and a far move together", true);

  // --- 8f. arbitration decides ONCE per pointer per tick (core, 2026-09-26). A long-press hold that lands on the very tick the
  //     drag leaves its dead zone is a tie the desk meets once its long-press slop is wider than the drag's (a touch-kind
  //     tuning, 20 over 10): Drag > LongPress, so the drag takes the note and it follows. The tie is one exact tick, so the row
  //     parks the loop (the frame gate) and steps the engine by hand, the input enqueued between the steps. Before the fix the
  //     two claimants sat in different archetype batches: the long press's claimed and failed the drag, the drag's claimed too
  //     and failed the long press — the pointer claimed by a dead recognizer, the note left where it was.
  await q("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 })");
  await settle();
  const n8f = (await entities()).find((e) => e.type === "desk.note" && e.active && e.id !== c);
  const tie = await q(`(async () => {
    const d = window.__desk, ce = d.engine, eng = ce.engine;
    const slop = d.gestures().longPressSlopPx;
    d.gestures({ longPressSlopPx: 20 });
    const thaw = eng.frame.freeze("rig:interact 8f");
    for (let i = 0; i < 1000 && !eng.frame.isParked(); i++) await new Promise((r) => setTimeout(r, 5));
    const parked = eng.frame.isParked();
    let t = performance.now();
    const step = () => { t += 16; eng.step(t); };
    const mods = { shift: false, ctrl: false, alt: false, meta: false, space: false };
    const ev = (kind, x, y, buttons) => ce.stack.queue.enqueue({ kind, pointerId: "mouse", device: "mouse", screenX: x, screenY: y, buttons, mods });
    const x = ${n8f.cx}, y = ${n8f.cy};
    ev("move", x, y, 0); step();
    ev("down", x, y, 1); step();
    for (let k = 0; k < 31; k++) step();   // held 31 × 16 ms: one tick short of the 500 ms hold
    ev("move", x + 15, y, 1); step();       // the hold's tick AND the drag's exit (15 px: past 10, inside 20)
    const grabbed = d.entity(${n8f.id}).grabbed;
    ev("move", x + 55, y + 20, 1); step();
    const at = d.entity(${n8f.id});
    ev("up", x + 55, y + 20, 0); step(); step();
    d.gestures({ longPressSlopPx: slop });
    thaw();
    return { parked, grabbed, dx: at.cx - x, dy: at.cy - y, slop: d.gestures().longPressSlopPx };
  })()`);
  await settle();
  check(tie.parked && tie.grabbed && near(tie.dx, 40) && near(tie.dy, 20), `a long-press hold on the drag's exit tick: the drag takes the note (grabbed ${tie.grabbed}) and it follows by (${tie.dx.toFixed(1)}, ${tie.dy.toFixed(1)}) of (40, 20) — the loop parked for the exact tick (${tie.parked}), the slop back to ${tie.slop}`);
  if (tie.grabbed) { await key("z", "KeyZ", 90, META); await settle(); }   // the move back: the desk as 8e left it

  // --- D3w: the whiteboard, the print, the notebook and the desk calendar at rest (interact-kinds.mjs) — after D2b's rows: 8d has
  //     flown back out to the root desk (the exit clears the selection) and 8e and 8f (core) leave it as they found it; each kind
  //     lays its object in a stretch of the desk of its own, far from the notes and the mini mat
  await kindsRig({ q, qa: (js) => tab.evaluate(js, { awaitPromise: true, timeoutMs: 30000 }), entity, entities, mouse, click, key, sleep, settle, check, near, META, SHIFT });

  // --- 16. THE DESK'S PICK (petition I27 — VibeField's right-click selects the object under the pointer, then grows the bar into its
  //     menu): a showcase in a stretch of the desk no row above used — four notes in a row, each overlapping the next; a mini mat with
  //     a note in its LIVE inside; a whiteboard; a notebook. A real RIGHT-click at each of ten points is read as a host reads it — a
  //     `contextmenu` listener, the event's client point less the desk's container rect, through `handle.pick` — and then a PRIMARY
  //     click at the same point (clear of the tap window) says what it selects. They agree everywhere: the note ON TOP where two overlap
  //     (the later sibling), each note clear of the next, the live inside's note as drawn — its mini mat (the inside is no member of
  //     this frame; a click there selects the mini mat) — and the face beside it, the whiteboard, the notebook; null on the bare mat
  //     and on the ruler band (the rulers are printed on the mat), where the click selects nothing. The listener's pick changes no
  //     selection, and ten picks in one task draw nothing and wake nothing.
  {
    const CAM = { x: -8000, y: 8000 };   // screen = world − CAM at zoom 1
    const W = (x, y) => ({ x: x + CAM.x, y: y + CAM.y });
    await key("Escape", "Escape", 27);
    await q(`window.__desk.setCamera({ x: ${CAM.x}, y: ${CAM.y}, zoom: 1 }); window.__desk.bar(false)`);   // the tray's pill is DOM over the desk
    await settle();
    const pre = await q("({ depth: window.__desk.depth(), hand: window.__desk.hand(), tray: window.__desk.handle.tray.isOpen(), ruler: window.__desk.panel?.params.ruler ?? null })");
    const show = await q(`(() => {
      const d = window.__desk, ops = d.engine.ops;
      const notes = ${JSON.stringify([150, 300, 450, 600].map((x) => W(x, 150)))}.map((at, i) => d.spawn("desk.note", { seed: 31 + i }, at));
      const m = ${JSON.stringify(W(260, 520))};
      const mat = ops.spawnWidget("desk.minimat", { x: m.x - 200, y: m.y - 150, w: 400, h: 300, props: { name: "Showcase" } });
      const board = d.spawn("desk.board", {}, ${JSON.stringify(W(760, 520))});
      const book = d.spawn("desk.notebook", { seed: 3, angle: 0 }, ${JSON.stringify(W(1080, 200))});
      return { notes, mat, board, book };
    })()`);
    await settle();
    const innerId = await q(`window.__desk.engine.ops.spawnWidget("desk.note", { x: 0, y: 0, w: 200, h: 200, parent: ${show.mat}, props: { seed: 35 } })`);
    await settle();
    const face = await q(`window.__desk.navFace(${show.mat})`);
    const drawn = await q(`window.__desk.handle.builder.shows(${innerId})`);
    // the inside note's centre (100, 100) in its own units, through the face's embedding M (inside → desk), as the face draws it at rest
    const inside = { x: face.affine.s * 100 + face.affine.ox - CAM.x, y: face.affine.s * 100 + face.affine.oy - CAM.y };
    const R = pre.ruler ?? { margin: 0, band: 0, on: false };
    check(pre.depth === 0 && pre.hand === null && pre.tray === false && R.on === true && face.presence === 1 && drawn === true,
      `the showcase laid at (${CAM.x}, ${CAM.y}): on the root desk (depth ${pre.depth}), nothing in hand, the drawer shut, the rulers printed (margin ${R.margin}, band ${R.band}); the mini mat's inside LIVE (presence ${face.presence}) with its note drawn in it (${drawn}) at (${inside.x.toFixed(1)}, ${inside.y.toFixed(1)})`);
    const POINTS = [
      { name: "two notes overlap — the one on top", x: 225, y: 150, want: show.notes[1] },
      { name: "the first note, clear of the second", x: 100, y: 150, want: show.notes[0] },
      { name: "the next two overlap — the one on top", x: 375, y: 150, want: show.notes[2] },
      { name: "the last note, clear of the third", x: 650, y: 150, want: show.notes[3] },
      { name: "the note drawn in the mini mat's live inside — its mini mat", x: inside.x, y: inside.y, want: show.mat },
      { name: "the mini mat's face beside it", x: 110, y: 630, want: show.mat },
      { name: "the whiteboard", x: 760, y: 520, want: show.board },
      { name: "the notebook", x: 1080, y: 200, want: show.book },
      { name: "the bare mat", x: 850, y: 200, want: null },
      { name: "the left ruler's band", x: R.margin + R.band / 2, y: 300, want: null },
    ];
    const BARE = [850, 200];
    // the host's listener: the right-click's point in CSS px of the view, the pick, and the selection either side of the pick
    await q(`window.__pickHeard = []; addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const d = window.__desk, r = d.handle.canvas.parentElement.getBoundingClientRect();
      const point = { x: e.clientX - r.left, y: e.clientY - r.top };
      const before = d.selection().join(), pick = d.handle.pick(point), after = d.selection().join();
      window.__pickHeard.push({ point, pick, before, after });
    }, { capture: true }); 0`);
    const root = await q("window.__desk.engine.canvas.current().frame");
    const typeOf = await q(`Object.fromEntries(${JSON.stringify([...show.notes, show.mat, show.board, show.book])}.map((id) => [id, window.__desk.entity(id)?.type]))`);
    for (const p of POINTS) {
      await q("window.__pickHeard.length = 0");
      await mouse("mouseMoved", p.x, p.y, { button: "none" });
      await mouse("mousePressed", p.x, p.y, { button: "right" });
      await sleep(30);
      await mouse("mouseReleased", p.x, p.y, { button: "right" });
      await settle();
      const heard = await q("window.__pickHeard");
      await sleep(350);   // clear of the tap window (280 ms): the primary click is a click of its own, never a double
      await click(p.x, p.y);
      await settle();
      const sel = await q("window.__desk.selection()");
      await key("Escape", "Escape", 27);   // a click on a note puts the pen on it (D2c): down
      await sleep(350);
      await click(BARE[0], BARE[1]);       // and deselect, so no menu stands over the next point
      await settle();
      await sleep(350);
      const h = heard[0];
      const pick = h?.pick;
      const agrees = pick === null ? sel.length === 0 : pick !== undefined && sel.length === 1 && sel[0] === pick.entity;
      const right = p.want === null ? pick === null : pick?.entity === p.want && pick.type === typeOf[p.want] && pick.canvas === root && pick.part === "";
      const said = pick === undefined ? "no contextmenu heard" : pick === null ? "null" : `${pick.type} #${pick.entity}${pick.part ? ` (${pick.part})` : ""}`;
      check(heard.length === 1 && near(h.point.x, p.x, 0.5) && near(h.point.y, p.y, 0.5) && h.before === h.after && agrees && right,
        `${p.name} (${p.x.toFixed(0)}, ${p.y.toFixed(0)}): the right-click's pick says ${said}; a primary click there selects [${sel.join(", ")}]`);
    }
    // ten picks in ONE task (nothing else runs between them): no redraw, no frame, no wake of the frame gate, no selection moved
    const quiet = await q(`(() => {
      const d = window.__desk, F = d.engine.engine.frame;
      const read = () => JSON.stringify({ redraws: d.handle.redraws(), frames: d.handle.perf().frames, wakes: F.sleepStats().wakes, selection: d.selection() });
      const a = read();
      const got = ${JSON.stringify(POINTS.map((p) => [p.x, p.y]))}.map(([x, y]) => d.handle.pick({ x, y })?.entity ?? null);
      return { same: read() === a, got };
    })()`);
    check(quiet.same && quiet.got.every((e, i) => e === POINTS[i].want), `ten picks in one task draw nothing, wake nothing and select nothing — and answer as above (${quiet.got.join(", ")})`);

    // --- 17. A SECONDARY BUTTON NEVER ACTS (petition I28 — the bar's right-click opens the host's menu, and that is ALL it does): on
    //     the same showcase, a real right-click at each of the ten points selects nothing and puts the editor on nothing, while the
    //     host's listener still hears it and `handle.pick` names what is there — the press is a POINT; a primary click on a note
    //     then does both (the control: the editor check can see one), and with the editor on a right-click on the bare mat still
    //     CLOSES it (its lease ends on the blur the press brings) while keeping the selection. Then, the mat's clocks pinned and the
    //     pointer parked on the bare mat, a right drag on a note, a right drag on the bare mat (where Space-drag pans), a middle
    //     click and a middle drag on the note: the still is byte-identical before and after — nothing moved, nothing panned, nothing
    //     selected — and no commit left the tab. Each press is sent as the hardware sends it (`buttons` with `button`), and the page's
    //     own pointerdowns say so.
    await q(`window.__pressHeard = []; addEventListener("pointerdown", (e) => { window.__pressHeard.push([e.button, e.buttons]); }, { capture: true }); 0`);
    const RIGHT = { button: "right", buttons: 2 };
    const MIDDLE = { button: "middle", buttons: 4 };
    for (const p of POINTS) {
      await q("window.__pickHeard.length = 0; window.__pressHeard.length = 0");
      await mouse("mouseMoved", p.x, p.y, { button: "none" });
      await mouse("mousePressed", p.x, p.y, RIGHT);
      await sleep(30);
      await mouse("mouseReleased", p.x, p.y, { button: "right", buttons: 0 });
      await settle();
      const got = await q(`({ heard: window.__pickHeard, press: window.__pressHeard, selection: window.__desk.selection(), editing: window.__desk.note.editing(),
        claimed: window.__desk.note.claimed(), focused: window.__desk.note.editorFocused() })`);
      await sleep(350);   // clear of the tap window, so no two right-clicks could ever pair into a double
      const pick = got.heard[0]?.pick;
      const names = p.want === null ? pick === null : pick?.entity === p.want && pick.type === typeOf[p.want];
      const said = pick === undefined ? "no contextmenu heard" : pick === null ? "null" : `${pick.type} #${pick.entity}`;
      const real = got.press.length === 1 && got.press[0][0] === 2 && got.press[0][1] === 2;
      check(real && got.heard.length === 1 && names && got.selection.length === 0 && got.editing === -1 && got.claimed.length === 0 && !got.focused,
        `I28 — ${p.name}: a right-click (the page's press [${got.press.map((b) => b.join("/")).join(" ")}] button/buttons) selects [${got.selection.join(", ")}] and puts the editor on ${got.editing === -1 ? "nothing" : `#${got.editing}`}${got.focused ? " (focused)" : ""}; the host's pick there says ${said}`);
    }
    // the control: a primary click on the first note selects it and puts the editor on it
    await click(POINTS[1].x, POINTS[1].y);
    await settle();
    const lent = await q("({ selection: window.__desk.selection(), editing: window.__desk.note.editing() })");
    check(lent.selection.length === 1 && lent.selection[0] === show.notes[0] && lent.editing === show.notes[0],
      `the control: a primary click on the first note selects [${lent.selection.join(", ")}] and puts the editor on #${lent.editing}`);
    // and a right-click elsewhere still CLOSES what a press closes — the editor's lease ends on the blur its press brings (the host's
    // surface, on its own DOM event) — while it clears no selection, as a primary click on the bare mat would
    await q("window.__pickHeard.length = 0");
    await mouse("mouseMoved", BARE[0], BARE[1], { button: "none" });
    await mouse("mousePressed", BARE[0], BARE[1], RIGHT);
    await sleep(30);
    await mouse("mouseReleased", BARE[0], BARE[1], { button: "right", buttons: 0 });
    await settle();
    const closed = await q("({ selection: window.__desk.selection(), editing: window.__desk.note.editing(), focused: window.__desk.note.editorFocused(), heard: window.__pickHeard.length })");
    await key("Escape", "Escape", 27);
    await sleep(350);
    await click(BARE[0], BARE[1]);
    await settle();
    await sleep(350);
    check(closed.heard === 1 && closed.editing === -1 && !closed.focused && closed.selection.length === 1 && closed.selection[0] === show.notes[0],
      `I28 — a right-click on the bare mat with the editor on the note: the editor on ${closed.editing === -1 ? "nothing" : `#${closed.editing}`}${closed.focused ? " (focused)" : ""}, the selection kept [${closed.selection.join(", ")}], the host's menu heard (${closed.heard})`);
    // the still, byte for byte: the mat's clocks pinned (rig:ruler's still), the pointer parked on the bare mat before and after
    await q("window.__desk.pinMat({ time: 3.7, goboTime: 57.14, noise: [0.37, 0.61], wind: 0 })");
    const shot = async () => (await tab.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data;
    const park = async () => { await mouse("mouseMoved", BARE[0], BARE[1], { button: "none" }); await settle(); };
    const stroke = async (from, to, held) => {
      await mouse("mouseMoved", from[0], from[1], { button: "none" });
      await mouse("mousePressed", from[0], from[1], held);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8, held);
      await mouse("mouseReleased", to[0], to[1], { button: held.button, buttons: 0 });
      await settle();
      await sleep(350);
    };
    await park();
    const at = async () => ({ camera: await q("window.__desk.camera()"), commits: await q("window.__desk.room.commits()"), note: await entity(show.notes[0]), selection: await q("window.__desk.selection()") });
    await q("window.__desk.room.commits()");   // the first call arms the count
    const a = await at();
    const before = await shot();
    await q("window.__pressHeard.length = 0");
    await stroke([100, 150], [160, 230], RIGHT);                      // a right drag on the first note
    await stroke(BARE, [BARE[0] - 120, BARE[1] + 80], RIGHT);         // a right drag on the bare mat
    await stroke([100, 150], [100, 150], MIDDLE);                     // a middle click on the note
    await stroke([100, 150], [160, 230], MIDDLE);                     // a middle drag on the note: over an object, no pan
    await park();
    const presses = await q("window.__pressHeard");
    const b = await at();
    const after = await shot();
    let differ = 0;
    if (after !== before) {
      const [p0, p1] = [decodePng(Buffer.from(before, "base64")), decodePng(Buffer.from(after, "base64"))];
      for (let i = 0; i < Math.min(p0.rgba.length, p1.rgba.length); i += 4) if (p0.rgba[i] !== p1.rgba[i] || p0.rgba[i + 1] !== p1.rgba[i + 1] || p0.rgba[i + 2] !== p1.rgba[i + 2]) differ++;
    }

    // --- 18. AN OBJECT TRIED ON (petition I68 — a person points at a setting and the object shows it before they choose): over the same
    //     pinned still, the showcase's mini mat tried on in charcoal is DRAWN in it — and that is all: its own vinyl stands, no commit
    //     leaves the tab — and, taken off, the still is the one before, byte for byte
    const vinyl = async () => (await entity(show.mat)).props.vinyl;
    const worn = await vinyl();
    const commits18 = await q("window.__desk.room.commits()");
    await q(`window.__desk.handle.tryOn([${show.mat}], { vinyl: "charcoal" }); 0`);
    await settle();
    const triedStill = await shot();
    const triedVinyl = await vinyl();
    await q("window.__desk.handle.tryOn([], null); 0");
    await settle();
    const offStill = await shot();
    const wrote = (await q("window.__desk.room.commits()")) - commits18;
    check(worn === "sage" && triedStill !== after && triedVinyl === worn && offStill === after && wrote === 0,
      `I68 — the mini mat tried on in charcoal: the still ${triedStill !== after ? "shows it" : "is as it was"}, its own vinyl ${triedVinyl} (${worn} before), ${wrote} commits; taken off, the still ${offStill === after ? "byte-identical to the one before" : "differs from the one before"}`);
    await q("window.__desk.pinMat(null)");
    const pressed = presses.map((x) => x.join("/")).join(" ");
    check(pressed === "2/2 2/2 1/4 1/4" && after === before && b.commits === a.commits && b.camera.x === a.camera.x && b.camera.y === a.camera.y && b.camera.zoom === a.camera.zoom
      && b.note.cx === a.note.cx && b.note.cy === a.note.cy && b.selection.length === 0,
      `I28 — a right drag on a note and on the bare mat, a middle click and a middle drag on the note (the page's presses ${pressed}): the still ${after === before ? "byte-identical" : `differs (${differ} px)`}, ${b.commits - a.commits} commits, the camera ${b.camera.x === a.camera.x && b.camera.y === a.camera.y && b.camera.zoom === a.camera.zoom ? "as it was" : `at (${b.camera.x}, ${b.camera.y}, ${b.camera.zoom}) of (${a.camera.x}, ${a.camera.y}, ${a.camera.zoom})`}, the note at (${b.note.cx.toFixed(1)}, ${b.note.cy.toFixed(1)}) of (${a.note.cx.toFixed(1)}, ${a.note.cy.toFixed(1)}), selected [${b.selection.join(", ")}]`);
    await q("window.__desk.bar(true)");
  }

  // --- 9. quiet at the end: no spring, nothing dirty
  const s = await settle();
  check(s.settled === true, `the desk settles (${s.redraws} redraws so far)`);
  logs.push(...(await faultsOf(tab)));   // the faults the engine CONTAINED — a skipped frame is an error too (D7)
  if (logs.length) console.log(`page errors:\n  ${logs.slice(0, 6).join("\n  ")}`);
  check(logs.length === 0, "no page errors");
  console.log(`\n${pass} passed, ${failN} failed`);
} catch (e) { console.log("THREW:", String(e.stack ?? e)); failN++; }
finally { await cleanup(); }
process.exit(failN ? 1 : 0);
