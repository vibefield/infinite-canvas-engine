// rig:open — THE OPENING (design-015 §8; D4b): *Marks on the Mat* v2's interaction pass (its page's `open.mjs`) re-aimed at
// apps/desk through a real Chrome. Page-level synthetic pointer and key events (CDP Input.* — nothing reaches the OS) on a desk
// of a notebook and a note spawned through `window.__desk`; the checks read the WORLD and the layer's hand. A double-click picks
// the notebook up: `Held`, the carry rising to 1 within the design's 560 ms + the cover, the frame the pose seam publishes AT the
// reading pose (the spread fits 1088 × 672: the height binds), the selection menu at the foot as the held bar (Send · four slots ·
// Done); the CAMERA IS IDENTICAL before and after every open/put-down (the ruling "no camera move", witnessed); idle-zero while held
// and still (no submit in 600 ms); the desk copy made once and standing through a held zoom; ⌘-wheel zooms the OBJECT about the
// pointer by exp(−Δ · 0.0105), a plain wheel and a middle-button drag pan it once brought close, and the camera never hears any of
// it; the desk behind is inert (a drag from the note moves nothing); EVERY WAY BACK — Esc, the bar's Done, a click on the soft desk,
// ⌘-wheel in past 0.72× (and the rest of that gesture MUTED: the desk's camera stands through its tail, a control past the mute),
// two taps on the object; the keyboard: Tab to the notebook, ⏎ opens, Esc lands it with the selection back; and THE COST (design-015
// §11.4): frames drawn back to back — a copy remade each frame, the hand alone over the standing copy, the rest frame — ms each.
// And THE WHITEBOARD IN HAND (D3t-a): the held bar's tools, dim where there is nothing for them — the wipe on a clean board, redo with no
// step ahead (petition I67) — the tip a list of three and the wipe a press, and the marker in hand marked (only it), the marker taken up, the
// pen shown over the melamine with the OS cursor hidden, a stroke by hand — pressed mid-stroke, ONE timed child at the lift, the
// raster's ink under its path, adopted (no replay) — `3` · ⌘Z · ⇧⌘Z · the bar's undo and redo · `t` · `e` (the marker laid down,
// the eraser rubbing a stroke away) · two taps are two dots · ⌘⌫ and its undo · the marker laid down in the last ink, and the
// tools' keys nobody's once it is. And THE NOTEBOOK IN HAND (D3t-b — open-notebook.mjs, §12): its pens, its page strokes as data, its turns.
// And THE DESK CALENDAR AT WORK (D3t-c — open-calendar.mjs, §13): a day selected, a line written as ONE event child, ⌫ and ⌘Z, the roll
// by the foot, the roll, a pull, the keys and the held bar, today, a note stuck to a day that goes with its month, unstuck, deleted
// with its pin and brought back with it.
// Exit 0 = every check passed; 1 = a check or a throw; 2 = the watchdog.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { faultsOf, launchChrome, openTab, watchPage } from "./cdp.mjs";
import { dblClick, hostLoad, median, minOf, watchdog } from "./timing.mjs";
import { notebookRows } from "./open-notebook.mjs";
import { calendarRig } from "./open-calendar.mjs";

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
  await tab.evaluate("window.__desk.bar(false)", { timeoutMs: 20000 });   // design-018 §5 (R2): its pixels are the renderer's alone — the tray's bar hidden
  await tab.send("Page.bringToFront");
  const q = (js) => tab.evaluate(js, { timeoutMs: 15000 });
  const settle = () => tab.evaluate("window.__desk.settle(4000)", { awaitPromise: true, timeoutMs: 15000 });
  const mouse = async (type, x, y, extra = {}) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
  const click = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await sleep(30); await mouse("mouseReleased", x, y); };
  /** Two instant taps within the window — the desk's double-click (D-D2b.1). */
  const dbl = (x, y) => dblClick(tab, x, y);   // the four events as one batch (K-H — timing.mjs)
  const key = async (k, code, vk, modifiers = 0) => { await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers }); await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers }); };
  /** A wheel as the PAGE receives it: Chrome hands a CDP mouseWheel to the page DIVIDED by the emulated dpr (interact.mjs §6), so the deltas are sent doubled. */
  const wheel = async (x, y, dy, modifiers = 0, dx = 0) => { await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: dx * 2, deltaY: dy * 2, modifiers }); await sleep(20); };
  const drag = async (from, to, steps = 6) => {
    await mouse("mouseMoved", from[0], from[1]); await mouse("mousePressed", from[0], from[1]);
    for (let i = 1; i <= steps; i++) { await mouse("mouseMoved", from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps, { buttons: 1 }); await sleep(16); }
    await sleep(40);
    await mouse("mouseReleased", to[0], to[1]);
  };
  const META = 4;
  const hand = () => q("window.__desk.hand()");
  const cam = () => q("window.__desk.camera()");
  const same = (a, b) => a.x === b.x && a.y === b.y && a.zoom === b.zoom;
  /** Wait for a truth, bounded. */
  const until = async (pred, ms = 2000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await pred()) return true; await sleep(25); } return false; };
  const held = () => until(async () => (await hand()) !== null, 1000);
  const settledInHand = () => until(async () => { const h = await hand(); return h?.settled === true && h.e === 1; }, 1500);
  const landed = () => until(async () => (await hand()) === null, 2500);

  // the desk: a notebook (its case centred at (300, 200) — screen = world at zoom 1, camera (0, 0)) and a note off to the lower right, a still mat
  await q("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 }); window.__desk.ambient('still')");
  const book = await q("window.__desk.spawn('desk.notebook', { seed: 3, angle: 0.08 }, { x: 300, y: 200 })");
  const note = await q("window.__desk.spawn('desk.note', { seed: 7 }, { x: 1120, y: 700 })");
  await settle();
  const cam0 = await cam();
  const notePos = await q(`(() => { const e = window.__desk.entity(${note}); return { x: e.x, y: e.y }; })()`);

  // ---- 1. the double-click picks it up; no camera move; the frame is the reading pose; the bar goes to the foot — §1–§3 under the
  //         DEFAULT ambient (D7): `idle` with the wind up (the pointer's move is a touch), so the copy's "once" and the idle-zero in
  //         hand hold while the wind's clocks run, not only on a still mat
  await q("window.__desk.ambient('idle')");
  await mouse("mouseMoved", 300, 200);
  check(await until(async () => (await q("window.__desk.ambient().phase")) === "live", 1000), "the wind is up for the pick-up (the default `idle` ambient, the pointer's move a touch)");
  const t0 = Date.now();
  await dbl(300, 200);
  check(await held(), "a double-click on the notebook picks it up (Held; the hand's frame published)");
  const okSettle = await settledInHand();
  const dt = Date.now() - t0;
  check(okSettle && dt < 1400, `the pickup settles at e = 1 in ${dt} ms (the design's 560 ms flight; the cover follows)`);
  const h1 = await hand();
  check(same(await cam(), cam0), `the camera is IDENTICAL after the pickup (${cam0.x}, ${cam0.y}, ×${cam0.zoom})`);
  // the reading size: the spread (360 × 252) fits 1088 × 672 — the height binds: s = 672 / 252, centred at (600, 56 + 336)
  check(h1 !== null && near(h1.frame.cx, 600) && near(h1.frame.cy, 392) && near(h1.frame.s, 672 / 252), `the frame on screen is the reading pose: centre (${h1?.frame.cx.toFixed(1)}, ${h1?.frame.cy.toFixed(1)}), ${h1?.frame.s.toFixed(4)} px/unit, hx ${h1?.frame.hx.toFixed(1)}`);
  await sleep(400);   // the bar's travel (340 ms)
  const bar = await q("(() => { const el = document.querySelector('[data-ice-selection-menu]'); if (!el) return null; const r = el.getBoundingClientRect(); return { held: el.dataset.held, done: !!el.querySelector('[data-act=\"done\"]'), tools: [...el.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool), top: r.top, bottom: r.bottom, label: el.getAttribute('aria-label') }; })()");
  check(bar !== null && bar.held === "true" && bar.done && bar.tools.length === 7 && bar.top > 720 && bar.bottom <= 800, `the selection menu became the held bar at the foot (y ${bar?.top.toFixed(0)}–${bar?.bottom.toFixed(0)}; ${bar?.tools.join(" · ")}; Done; "${bar?.label}")`);

  // ---- 2. idle-zero in hand; the desk copy made once — the wind's window (20 s) still open: the desk behind the hand stands still
  await settle();
  const copies0 = await q("window.__desk.holdCopies()");
  const n0 = await q("window.__desk.submits().total");
  await sleep(600);
  const n1 = await q("window.__desk.submits().total");
  check(n1 === n0, `idle-zero while held and still, the wind up: ${n1 - n0} submits in 600 ms`);
  check(copies0 >= 1, `the desk copy behind the hand: ${copies0} made for the pickup (once when it settled, plus the flight's frames the pointer disturbed)`);
  check((await q("window.__desk.holdCopies()")) === copies0, "…and the wind remakes none of it (design-015 §8 \"rendered ONCE\"; §11.4 \"0 per held frame\")");

  // ---- 3. the wheel is the held object's, never the camera's; the copy stands
  await wheel(700, 400, -60, META);
  await settle();
  const v1 = await q(`window.__desk.heldView(${book})`);
  // about the pointer: pan' = (p − C)(1 − r) with C the reading pose's centre (600, 392) and p (700, 400)
  const r1 = Math.exp(60 * 0.0105);
  check(v1 !== null && near(v1.zoom, r1, 1e-9) && near(v1.panX, 100 * (1 - r1), 1e-6) && near(v1.panY, 8 * (1 - r1), 1e-6), `⌘-wheel brings it closer about the pointer: zoom ${v1?.zoom.toFixed(4)} = exp(60 · 0.0105), pan (${v1?.panX.toFixed(1)}, ${v1?.panY.toFixed(1)}) = (p − C)(1 − r)`);
  check(same(await cam(), cam0), "…and the camera never heard it");
  const copies1 = await q("window.__desk.holdCopies()");
  check(copies1 === copies0, `the desk copy stands through the held zoom (${copies1} made)`);
  await wheel(700, 400, 30, 0, 20);
  await settle();
  const v2 = await q(`window.__desk.heldView(${book})`);
  check(v2 !== null && near(v2.panX, v1.panX - 20, 1e-6) && near(v2.panY, v1.panY - 30, 1e-6), `brought close, a plain wheel pans it (${v2?.panX.toFixed(1)}, ${v2?.panY.toFixed(1)})`);
  await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 600, y: 400, button: "middle", buttons: 4, clickCount: 1 });
  for (let i = 1; i <= 5; i++) { await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 600 + i * 8, y: 400 + i * 4, button: "middle", buttons: 4 }); await sleep(16); }
  await sleep(30);
  await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 640, y: 420, button: "middle", buttons: 0, clickCount: 1 });
  await settle();
  const v3 = await q(`window.__desk.heldView(${book})`);
  check(v3 !== null && near(v3.panX, v2.panX + 40, 1e-6) && near(v3.panY, v2.panY + 20, 1e-6), `a middle-button drag pans it too (${v3?.panX.toFixed(1)}, ${v3?.panY.toFixed(1)})`);
  check(same(await cam(), cam0) && (await hand()) !== null, "…the camera still stands, the object still in hand");
  await q("window.__desk.ambient('still')");   // the rest of the rig on a still mat: its settles wait for a quiet desk

  // ---- 4. Esc puts it down: it flies home and lands; the camera identical; still selected
  await key("Escape", "Escape", 27);
  check(await until(async () => { const h = await hand(); return h === null || h.landing; }, 600), "Esc: the object lets go and flies home");
  check(await landed(), "…and lands: nothing in hand");
  check(same(await cam(), cam0), "the camera is IDENTICAL after the put-down");
  const sel1 = await q("window.__desk.selection()");
  check(sel1.length === 1 && sel1[0] === book, "it stays selected (↩ opens it again)");
  await settle();
  await sleep(300);

  // ---- 5. ⏎ picks the selected notebook up; the desk behind is inert; a click on the soft desk puts it down
  await key("Enter", "Enter", 13);
  check(await settledInHand(), "↩ with the notebook selected picks it up again");
  await drag([1120, 700], [1000, 600]);   // from the note — outside the held frame: a drag on the soft desk at the reading size
  await settle();
  const noteAfter = await q(`(() => { const e = window.__desk.entity(${note}); return { x: e.x, y: e.y, selected: e.selected }; })()`);
  check(noteAfter.x === notePos.x && noteAfter.y === notePos.y && !noteAfter.selected && (await hand()) !== null, "the desk behind is inert: a drag from the note moves nothing, selects nothing, and (moved) is not a click");
  await wheel(1100, 700, -80);
  await settle();
  check(same(await cam(), cam0) && near((await q(`window.__desk.heldView(${book})`)).zoom, 1, 1e-9), "a plain wheel at the reading size is nobody's: neither the camera nor the held zoom moved");
  await click(1120, 760);
  check(await landed(), "a click on the soft desk puts it down");
  check(same(await cam(), cam0), "…the camera still identical");
  await settle();

  // ---- 6. the bar's Done puts it down
  await dbl(300, 200);
  check(await settledInHand(), "picked up again (double-click)");
  await sleep(400);
  await q("document.querySelector('[data-act=\"done\"]').click()");
  check(await landed(), "the held bar's Done puts it down");
  await settle();

  // ---- 7. ⌘-wheel in past 0.72× puts it down — and the rest of that gesture is MUTED
  await dbl(300, 200);
  check(await settledInHand(), "picked up again");
  // one gesture: the event that crosses the floor and its tail, 20 ms apart (a real wheel's cadence) — the tail lands inside the 400 ms mute
  await wheel(600, 400, 40, META);   // exp(−0.42) = 0.657 < 0.72
  for (let i = 0; i < 6; i++) await wheel(600, 400, 40, META);
  check(await landed(), "⌘-wheel in past 0.72× puts it down");
  await settle();
  check(same(await cam(), cam0), "…and the gesture's tail never zooms the desk (muted)");
  await sleep(500);
  await wheel(600, 400, 40);
  await settle();
  const camMoved = !same(await cam(), cam0);
  check(camMoved, "…past the mute a wheel is the desk's again (the control)");
  await q(`window.__desk.setCamera(${JSON.stringify(cam0)})`);
  await settle();

  // ---- 8. two taps on the object put it down (the notebook's case rule, generalised) — on its CASE: since D3t-b a page takes the pen
  //         (two taps there are two dots), so the taps land on the right board's fore-edge, past the pages' squares
  await dbl(300, 200);
  check(await settledInHand(), "picked up again");
  const f8 = (await hand()).frame;
  await dbl(f8.cx + 178.6 * f8.s, f8.cy);
  check(await landed(), "two taps on the held object's case put it down");
  await settle();

  // ---- 9. the keyboard: Tab to the notebook, ⏎ opens, Esc lands it with the selection back
  await click(60, 760);   // the bare desk: nothing selected
  await settle();
  check((await q("window.__desk.selection()")).length === 0, "a click on the bare desk clears the selection");
  await key("Tab", "Tab", 9);
  const selTab = await q("window.__desk.selection()");
  check(selTab.length === 1 && selTab[0] === book, "Tab selects the first object in reading order: the notebook");
  await key("Enter", "Enter", 13);
  check(await settledInHand(), "⏎ picks it up");
  await key("Escape", "Escape", 27);
  check(await landed(), "Esc lands it");
  const selBack = await q("window.__desk.selection()");
  check(selBack.length === 1 && selBack[0] === book && same(await cam(), cam0), "…with the selection back on it and the camera identical");
  await settle();

  // ---- 10. the cost (design-015 §11.4): frames back to back — a copy remade each, the hand alone, the rest frame; and the held frame
  //          as the desk draws it under the DEFAULT ambient with the wind up (D7): no copy, no frame. A SECOND notebook lies on the desk
  //          behind (D7): the copy's layers and meshes are its own, so remaking it neither refits nor re-uploads the hand's (nor they its)
  await q("window.__desk.spawn('desk.notebook', { seed: 5, angle: -0.06 }, { x: 1060, y: 250 })");
  await settle();
  await q("window.__desk.ambient('idle')");
  await dbl(300, 200);
  check(await settledInHand(), "picked up for the cost");
  await sleep(400);
  const idleCost0 = { copies: await q("window.__desk.holdCopies()"), submits: await q("window.__desk.submits().total"), phase: await q("window.__desk.ambient().phase") };
  await sleep(600);
  const idleCost = { copies: (await q("window.__desk.holdCopies()")) - idleCost0.copies, submits: (await q("window.__desk.submits().total")) - idleCost0.submits };
  console.log(`  cost under the default ambient (idle, the wind ${idleCost0.phase}): ${idleCost.submits} submits, ${idleCost.copies} desk copies in 600 ms held — 0 ms per held frame`);
  check(idleCost0.phase === "live" && idleCost.copies === 0 && idleCost.submits === 0, `a held frame under the default ambient costs nothing while the desk stands: ${idleCost.copies} copies, ${idleCost.submits} submits in 600 ms, the wind ${idleCost0.phase}`);
  await q("window.__desk.ambient('still')");
  // SEVEN ROUNDS, THE MINIMUM (K-H): one holdCost is a single drained batch per arm, and on a loaded host one call read the copy
  // −0.76 … +4.33 ms over the hand (load 147) — a burst lands in one arm and not the other. Each round warms itself (K7a) and draws
  // its arms back to back (they share the round's load); a cost is the MINIMUM over the rounds — load only ever adds time to a
  // drained batch — and the copy's is min(copy) − min(hand) on the GPU PLUS its main-thread share (D-KH.4): the batches are GPU
  // bound (render() spends 0.05–0.2 ms of CPU against 3.4+ ms of GPU), so a main-thread cost in the copy's path hides inside the
  // GPU's time — a 2 ms busy-wait there read 2.2 ms of cpu a frame and left the GPU difference at 0.58 ms (the minima of 6) — unless it is counted on its own
  const rounds = [];
  for (let i = 0; i < 7; i++) rounds.push(await tab.evaluate("window.__desk.holdCost(40)", { awaitPromise: true, timeoutMs: 60000 }));
  const arm = (k, f = "ms") => rounds.map((r) => r[k][f]);
  const copyMs = minOf(arm("copy")); const handMs = minOf(arm("hand")); const restMs = minOf(arm("rest")); const standMs = minOf(arm("standing"));
  const copyCpu = minOf(arm("copy", "cpu")) - minOf(arm("hand", "cpu"));
  const copyCost = copyMs - handMs + Math.max(0, copyCpu);
  const us = (k) => (minOf(arm(k, "cpu")) * 1000).toFixed(0);
  console.log(`  cost (ms/frame, 40 back to back, GPU drained, every frame drawn in full; the MIN of 7 rounds, medians after · load ${hostLoad()}): the copy remade each frame ${copyMs.toFixed(2)} (${median(arm("copy")).toFixed(2)}; cpu ${us("copy")} µs) · the hand alone ${handMs.toFixed(2)} (${median(arm("hand")).toFixed(2)}; cpu ${us("hand")} µs) · the rest frame ${restMs.toFixed(2)} (${median(arm("rest")).toFixed(2)}; cpu ${us("rest")} µs) · the held frame STANDING (K7a: its layer laid again undrawn) ${standMs.toFixed(2)} (${median(arm("standing")).toFixed(2)}; cpu ${us("standing")} µs)`);
  check(standMs < handMs, `a held frame standing lays the hand's layer again undrawn: ${standMs.toFixed(2)} ms against ${handMs.toFixed(2)} drawn in full (K7a; the minima of 7 rounds)`);
  check(copyCost <= 1.5, `with a second notebook behind the hand, the desk copy + its blur costs ${copyCost.toFixed(2)} ms over the hand alone — ${(copyMs - handMs).toFixed(2)} on the GPU + ${Math.max(0, copyCpu).toFixed(2)} on the main thread, the minima of 7 rounds at load ${hostLoad()} (design-015 §11.4: ≤ 1.5 ms, once per settled desk; 0 per held frame — the row above, the wind up)`);
  console.log(`  note: a held frame is the OPEN spread at ${(672 / 252).toFixed(2)}× plus the hand's two composites — ${(handMs / restMs).toFixed(1)}× the rest frame's closed book at 1×; the object's own cost at its reading size, not the hand's overhead (the copy's is the number above)`);
  await key("Escape", "Escape", 27);
  await landed();

  // ---- 11. THE WHITEBOARD IN HAND (D3t-a): the held bar's tools live, the pen that draws, the strokes as ONE child each, the
  //          document's history, the eraser, the wipe, the keys only while held, the marker laid down in the last ink
  const wb = await q("window.__desk.spawn('desk.board', { cap: 'blue' }, { x: 700, y: 300 })");
  await settle();
  await dbl(700, 300);
  check(await settledInHand(), "a double-click on the whiteboard picks it up");
  await sleep(400);
  const barOf = () => q("(() => { const el = document.querySelector('[data-ice-selection-menu]'); return { tools: [...el.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool), hot: [...el.querySelectorAll('[data-tool][aria-pressed=\"true\"]')].map((b) => b.dataset.tool), dim: [...el.querySelectorAll('[data-tool].is-dim[aria-disabled=\"true\"]')].map((b) => b.dataset.tool) }; })()");
  const dimIs = (ids) => until(async () => (await barOf()).dim.join() === ids.join(), 1500);
  const press = (tool) => q(`document.querySelector('[data-ice-selection-menu] [data-tool="${tool}"]').click()`);
  const bar1 = await barOf();
  // nine since petition I67: the tip and the wipe, on keys alone before, stand between the eraser and the history. A tool with nothing to
  // do NOW is dim: on a board just laid down the WIPE (no ink on it) and REDO (no step ahead) — and not UNDO: the history is the
  // document's, not the board's, and its last step is the board's own laying down (`__desk.spawn` is one undoable transaction)
  check(JSON.stringify(bar1.tools) === JSON.stringify(["marker:black", "marker:blue", "marker:red", "marker:green", "eraser", "tip", "wipe", "undo", "redo"]), `the held bar's tools: ${bar1.tools.join(" · ")}`);
  check(bar1.dim.join() === "wipe,redo", `on a clean board the wipe and redo have nothing to do and are dim, every other tool live (dim: ${bar1.dim.join(" · ") || "none"})`);
  check(JSON.stringify(bar1.hot) === JSON.stringify(["marker:blue"]), `the marker in hand is marked — the cap's blue, and only it (${bar1.hot.join(", ")})`);
  const wf = (await hand()).frame;
  // the melamine's top-left on the desk is (700 − 240 + 9, 300 − 160 + 9); in hand a desk point is at the frame's centre + (p − c)·s
  const mel = (mx, my) => [wf.cx + (469 + mx - 700) * wf.s, wf.cy + (149 + my - 300) * wf.s];
  const pen = () => q(`window.__desk.kinds.pen(${wb})`);
  const rows = () => q(`window.__desk.kinds.strokeRows(${wb})`);
  const cursor = () => q("document.querySelector('canvas')?.parentElement?.style.cursor ?? null");
  check(await until(async () => (await pen())?.take === 1, 1500), "the marker is taken up into the hand as the board comes into it");
  // idle-zero in hand (D7): the board has no cover — once the carry and the marker settle, nothing of it moves
  await settle();
  const wbN0 = await q("window.__desk.submits().total");
  await sleep(600);
  const wbN = (await q("window.__desk.submits().total")) - wbN0;
  check(wbN === 0, `idle-zero with the whiteboard held and still: ${wbN} submits in 600 ms`);
  const [hx, hy] = mel(120, 120);
  await mouse("mouseMoved", hx, hy);
  check(await until(async () => (await pen())?.shown === 1 && (await cursor()) === "none", 1000), `over the melamine the pen is shown at the hand and the OS cursor hidden (cursor "${await cursor()}")`);
  check((await pen())?.press === 0, "hovering: the nib stands off the board (press 0)");
  /** A stroke by hand across the melamine: the press, `n` frames of moves, the release — each frame a sample. */
  const stroke = async (from, to, n = 8, mid = null) => {
    const [ax, ay] = mel(...from);
    await mouse("mouseMoved", ax, ay); await mouse("mousePressed", ax, ay);
    for (let i = 1; i <= n; i++) { const [x, y] = mel(from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n + Math.sin(i) * 6); await mouse("mouseMoved", x, y, { buttons: 1 }); await sleep(20); if (i === n >> 1 && mid) await mid(); }
    await sleep(30);
    const [bx, by] = mel(...to);
    await mouse("mouseReleased", bx, by);
  };
  const replays0 = await q("window.__desk.kinds.replays()");
  let midPen = null;
  let midLive = null;
  await stroke([60, 60], [300, 90], 10, async () => { midPen = await pen(); midLive = (await q("window.__desk.kinds.hand()"))?.live; });
  check(midPen?.press > 0.5 && midLive?.samples > 2, `mid-stroke the pen is pressed (press ${midPen?.press.toFixed(2)}) and the stroke is in hand (${midLive?.samples} samples, live in the stroke layer)`);
  check(await until(async () => (await rows()).length === 1, 1500), "the lift: ONE desk.stroke child of the board");
  const s1 = (await rows())[0];
  check(s1?.ink === "blue" && s1.tool === "marker" && !s1.erase && s1.timed === s1.points.length && s1.points.length >= 10, `…in the ink in hand (${s1?.ink}), each sample timed (${s1?.timed} of ${s1?.points.length})`);
  check((await q("window.__desk.kinds.replays()")) === replays0, "…and the ink ADOPTED it: no replay (the raster already holds the stroke, wet)");
  const inner1 = s1.points.slice(2, -2);
  const ink1 = await tab.evaluate(`window.__desk.kinds.inkAt(${wb}, ${JSON.stringify(inner1)})`, { awaitPromise: true, timeoutMs: 15000 });
  check(ink1?.alpha.every((a) => a > 96) === true, `the raster's ink under the path: coverage ${ink1?.alpha.slice(0, 6).join(", ")}… (every sample > 96 of 255)`);
  check(await dimIs(["redo"]), `ink on the board: the wipe comes live, redo alone still dim (dim: ${(await barOf()).dim.join(" · ") || "none"})`);
  // `3` — the red marker: the hot slot follows; a second stroke, red
  await key("3", "Digit3", 51);
  const hotIs = (id) => until(async () => JSON.stringify((await barOf()).hot) === JSON.stringify([id]), 1000);
  check(await hotIs("marker:red"), "`3` takes the red marker — the bar's mark moves with it");
  await stroke([60, 200], [300, 180], 8);
  check(await until(async () => (await rows()).length === 2 && (await rows())[1].ink === "red", 1500), "a second stroke, red — its own child");
  // the history is the document's
  await key("z", "KeyZ", 90, META);
  check(await until(async () => (await rows()).length === 1, 1000), "⌘Z removes the last stroke (the child entity goes)");
  check(await dimIs([]), `…and the bar's Redo comes live: a step ahead now (dim: ${(await barOf()).dim.join(" · ") || "none"})`);
  await key("z", "KeyZ", 90, META | 8);
  check(await until(async () => (await rows()).length === 2, 1000), "⇧⌘Z restores it");
  await q("document.querySelector('[data-tool=\"undo\"]').click()");
  check(await until(async () => (await rows()).length === 1, 1000), "the bar's Undo does the same");
  await q("document.querySelector('[data-tool=\"redo\"]').click()");
  check(await until(async () => (await rows()).length === 2, 1000), "…and its Redo");
  // `t` — the tip
  const tip0 = (await q(`window.__desk.entity(${wb})`)).props.tip;
  await key("t", "KeyT", 84);
  check(await until(async () => (await q(`window.__desk.entity(${wb})`)).props.tip === "chisel", 1000), `\`t\` turns the tip: ${tip0} → chisel`);
  // the tip from the bar (petition I67): a list of the three, each drawn as it lays a line, the one it has marked; one taken by name
  const tips = () => q("[...document.querySelectorAll('[data-ice-selection-menu] [data-choices=\"tip\"] [data-choice]')].map((b) => ({ id: b.dataset.choice, marked: b.getAttribute('aria-checked') === 'true', drawing: b.querySelector('svg path')?.getAttribute('d') ?? '' }))");
  await press("tip");
  await until(async () => (await tips()).length > 0, 1000);
  const tips1 = await tips();
  const drawings = new Set(tips1.map((t) => t.drawing));
  check(tips1.map((t) => t.id).join() === "fine,bullet,chisel" && tips1.filter((t) => t.marked).map((t) => t.id).join() === "chisel" && drawings.size === 3 && !drawings.has(""), `the bar's Tip lists ${tips1.map((t) => `${t.id}${t.marked ? " ✓" : ""}`).join(" · ")}, each its own drawing (${drawings.size})`);
  await q(`document.querySelector('[data-ice-selection-menu] [data-choices="tip"] [data-choice="${tip0}"]').click()`);
  check(await until(async () => (await q(`window.__desk.entity(${wb})`)).props.tip === tip0 && (await tips()).length === 0, 1000), `…and one taken is the marker's, the list closed: chisel → ${tip0}`);
  // `e` — the eraser: the marker laid down, the eraser rubbing at the hand; a rub across the first stroke erases it
  await key("e", "KeyE", 69);
  check(await hotIs("eraser"), "`e` takes the eraser — marked");
  await mouse("mouseMoved", ...mel(150, 150));
  check(await until(async () => { const p = await pen(); return p?.take === 0 && p.rub === 1; }, 1500), "…the marker laid down, the eraser at the hand");
  await stroke([60, 60], [300, 90], 10);
  check(await until(async () => (await rows()).length === 3 && (await rows())[2].erase === true, 1500), "an eraser stroke is a child too (erase)");
  const ink1b = await tab.evaluate(`window.__desk.kinds.inkAt(${wb}, ${JSON.stringify(inner1)})`, { awaitPromise: true, timeoutMs: 15000 });
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);
  check(ink1b !== null && mean(ink1b.alpha) < mean(ink1.alpha) * 0.5, `…and the first stroke's ink under it is rubbed away (mean coverage ${mean(ink1.alpha).toFixed(0)} → ${mean(ink1b.alpha).toFixed(0)})`);
  await key("e", "KeyE", 69);
  check(await hotIs("marker:red"), "`e` again: the marker it took over from (red)");
  // two instant taps on the melamine are two dots, never a way back
  await dbl(...mel(200, 250));
  await sleep(300);
  check((await hand()) !== null && (await rows()).length === 5, `two taps on the melamine are two dots — still in hand (${(await rows()).length} strokes)`);
  // ⌘⌫ wipes — one transaction, itself undoable
  await key("Backspace", "Backspace", 8, META);
  check(await until(async () => { const r = await rows(); return r.length === 6 && r[5].tool === "wipe"; }, 1000), "⌘⌫ wipes the board: one `wipe` child");
  const wiped = await tab.evaluate(`window.__desk.kinds.inkAt(${wb}, [])`, { awaitPromise: true, timeoutMs: 15000 });
  check(wiped?.inked === 0, `…the raster clean (${wiped?.inked} inked texels)`);
  await key("z", "KeyZ", 90, META);
  let unwiped = null;
  // the replay lands at the next frame's record: wait for it
  const back = await until(async () => { unwiped = await tab.evaluate(`window.__desk.kinds.inkAt(${wb}, [])`, { awaitPromise: true, timeoutMs: 15000 }); return (await rows()).length === 5 && unwiped?.inked > 0; }, 1500);
  check(back, `⌘Z brings the ink back (${unwiped?.inked} inked texels)`);
  // the same wipe by its press on the bar (petition I67): one `wipe` child, and with nothing left on the board the wipe is dim again
  await press("wipe");
  check(await until(async () => { const r = await rows(); return r.length === 6 && r[5].tool === "wipe"; }, 1000) && (await dimIs(["wipe", "redo"])), `the bar's Wipe does the same, and is dim once the board is clean (dim: ${(await barOf()).dim.join(" · ") || "none"})`);
  await key("z", "KeyZ", 90, META);
  check(await until(async () => (await rows()).length === 5, 1000) && (await dimIs([])), "…⌘Z again: the ink is back, the wipe live with it");
  // put down: the marker lies down in the ink last used; the keys are the board's only while held
  await key("Escape", "Escape", 27);
  check(await landed(), "Esc puts the board down");
  const props = (await q(`window.__desk.entity(${wb})`)).props;
  check(props.cap === "red" && (await pen())?.take === 0, `the marker lies down capped in the ink last used (cap ${props.cap}, taken up ${(await pen())?.take})`);
  await key("2", "Digit2", 50);
  await sleep(200);
  check((await q(`window.__desk.entity(${wb})`)).props.cap === "red" && (await rows()).length === 5, "on the desk `2` is nobody's: the tools' keys route only while held");
  // on the desk the selected board keeps one act of its own, the wipe — live, for there is ink on it (petition I67)
  const deskActs = () => q("[...document.querySelectorAll('[data-ice-selection-menu] [data-act]')].map((b) => `${b.dataset.act}${b.classList.contains('is-dim') ? ' (dim)' : ''}`)");
  check(await until(async () => (await deskActs()).join() === "send,kind.wipe,duplicate,tape,more,delete", 1500), `put down, the board's menu offers its Wipe past Send, live (${(await deskActs()).join(" · ")})`);
  await settle();

  // ---- 12. THE NOTEBOOK IN HAND (D3t-b): open-notebook.mjs
  await notebookRows({ q, settle, mouse, click, dbl, key, check, until, sleep, hand, landed, settledInHand, META });

  // ---- 13. THE DESK CALENDAR AT WORK (D3t-c — open-calendar.mjs)
  await calendarRig({ tab, q, settle, mouse, dbl, key, sleep, check, until, hand, META });

  // ---- 14. A HOST'S HOLD (petition I20): a page mounted as VibeField mounts the layer — `rig.html?hold=116,100,560`, the layer's
  //          `hold: { top: 116, band: 100, travelMs: 560 }` — picks the notebook up: the fit lands 116 under the view's top and 100
  //          above its foot (the pose seam's frame), the anchor carries the travel, and the held bar TRAVELS 560 ms — its transform's
  //          transitions timed on the page's clock from the first one's run to the last one's end (or its cancel: the bar takes the
  //          transition off as its travel ends), within a frame. (§1–§13 above ran on the plain page: the fit 56 / 72, the bar's 340.)
  {
    const tab2 = await openTab(chrome.port, `http://127.0.0.1:${PORT}/apps/desk/dist/rig.html?hold=116,100,560`);
    await tab2.send("Runtime.enable"); await tab2.send("Log.enable"); await tab2.send("Page.enable");
    watchPage(tab2, logs, { name: "hold" });
    await tab2.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 2, mobile: false });
    for (let i = 0; i < 200; i++) { await tab2.send("Page.bringToFront"); if (await tab2.evaluate("typeof window.__desk === 'object' && window.__desk.state.ready", { timeoutMs: 20000 })) break; await sleep(200); }
    await tab2.evaluate("window.__desk.bar(false)", { timeoutMs: 20000 });
    const q2 = (js) => tab2.evaluate(js, { timeoutMs: 15000 });
    await q2("window.__desk.setCamera({ x: 0, y: 0, zoom: 1 }); window.__desk.ambient('still')");
    await q2("window.__desk.spawn('desk.notebook', { seed: 3, angle: 0.08 }, { x: 300, y: 200 })");
    await tab2.evaluate("window.__desk.settle(4000)", { awaitPromise: true, timeoutMs: 15000 });
    // the bar's travel on the page's own clock: from the transform's first transition run to the end (or the cancel) of the last one —
    // the held bar's width is measured again once its tools are in, so its place is written again and the transition restarts on the
    // way (a cancel and a run) — and the page's frames meanwhile
    await q2(`(() => {
      const t = (window.__travel = { run: null, end: null, runs: 0, running: 0, how: "", frames: [] });
      const menu = () => document.querySelector("[data-ice-selection-menu]");
      const on = (type, fn) => document.addEventListener(type, (e) => { if (e.target === menu() && e.propertyName === "transform") fn(type); }, true);
      on("transitionrun", () => {
        t.runs += 1; t.running += 1; t.end = null;
        if (t.run !== null) return;
        t.run = performance.now();
        const tick = (ts) => { t.frames.push(ts); if (ts - t.frames[0] < 1500) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      for (const how of ["transitionend", "transitioncancel"]) on(how, (type) => { t.running = Math.max(0, t.running - 1); if (t.running === 0) { t.end = performance.now(); t.how = type; } });
      return 0;
    })()`);
    await dblClick(tab2, 300, 200);
    const inHand = await until(async () => { const h = await q2("window.__desk.hand()"); return h?.settled === true && h.e === 1; }, 2500);
    const h2 = await q2("window.__desk.hand()");
    const top = (h2?.frame.cy ?? 0) - (h2?.frame.hy ?? 0);
    const foot = 800 - ((h2?.frame.cy ?? 0) + (h2?.frame.hy ?? 0));
    check(inHand && near(top, 116, 1e-6) && near(foot, 100, 1e-6), `a host's hold (116 / 100): the notebook's fit in hand lands ${top.toFixed(3)} under the view's top and ${foot.toFixed(3)} above its foot (the pose seam's frame; HOLD's own is 56 / 72)`);
    const travelled = await until(() => q2("(() => { const t = window.__travel; return t.end !== null && t.running === 0 && performance.now() - t.end > 150; })()"), 3000);
    const tr = await q2("window.__travel");
    const anchorTravel = await q2("window.__desk.handle.selection.anchor().held?.travelMs ?? null");
    const gaps = tr.frames.slice(1).map((f, i) => f - tr.frames[i]);
    const frameMs = gaps.length > 0 ? median(gaps) : 1000 / 60;
    const ms = tr.end - tr.run;
    check(travelled && anchorTravel === 560 && Math.abs(ms - 560) <= frameMs, `…and the held bar travels ${ms.toFixed(1)} ms to the foot (the anchor's ${anchorTravel}; ${tr.runs} run${tr.runs === 1 ? "" : "s"}, the last ${tr.how === "transitionend" ? "ended" : "taken off"}; a frame ${frameMs.toFixed(1)} ms — within one of 560; the bar's own is 340)`);
    logs.push(...(await faultsOf(tab2, "hold")));
    tab2.close();
  }

  logs.push(...(await faultsOf(tab)));   // the faults the engine CONTAINED — a skipped frame is an error too (D7)
  if (logs.length) console.log(`  page log:\n  ${logs.slice(0, 8).join("\n  ")}`);
  check(logs.length === 0, `no page exceptions or errors (${logs.length})`);
} catch (e) {
  console.log(`THROW ${e?.stack ?? e}`);
  failN += 1;
} finally {
  await cleanup();
}
console.log(`\nrig:open — ${pass} passed, ${failN} failed`);
process.exit(failN > 0 ? 1 : 0);
