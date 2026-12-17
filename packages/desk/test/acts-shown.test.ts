// @vitest-environment node
// WHAT A HOST'S BAR SHOWS OF A KIND'S ACTS, AND TRIES ON (petitions I67, I68 — VibeField's object menus): the desk fills an act's choices
// with the colours the KIND's look names (`choiceSwatches` — an act is declared once with its type and knows no theme), a held switch
// carries `pressed`, a held tool's state reads the document's history, and `handle.tryOn` draws an object as a choice would make it —
// nothing written, nothing the anchor says moved. Kinds of the test's own, on the fake device.
import { type HeldToolDef, type MenuActionDef, p, type WidgetType } from "@ice/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { swatched } from "../src/compose/marks";
import type { KindPass } from "../src/kind";
import type { ObjectKind } from "../src/kinds/world";
import { defineObject } from "../src/object";
import { mountLayer } from "./layer-mount";

const INKS = [{ id: "blue", label: "Blue" }, { id: "red", label: "Red" }, { id: "own", label: "Its own", swatch: "#123456" }];
/** The props each record was made with, as the kind was handed them. */
const drawn: Readonly<Record<string, unknown>>[] = [];
const INK: MenuActionDef = { id: "ink", label: "Ink", choices: (c) => INKS.map((i) => ({ ...i, ...(c.entities.every((e) => c.props(e).ink === i.id) ? { current: true } : {}) })), run: (api, taken) => { for (const e of api.entities) if (taken !== undefined) api.setProps(e, { ink: taken.id }); } };
const TOOLS: readonly HeldToolDef[] = [
  { id: "tint", label: "Tint", kind: "action", run: () => {}, choices: () => INKS },
  { id: "lamp", label: "Lamp", kind: "action", run: (api) => { api.setProps({ lit: api.props().lit !== true }); }, state: (c) => ({ pressed: c.props().lit === true }) },
  { id: "undo", label: "Undo", kind: "action", run: (api) => { api.undo(); }, state: (c) => (c.history?.undo === true ? undefined : { enabled: false }) },
];
const throws = { colours: false };

function sheet(name: string, over: Partial<ObjectKind> = {}): WidgetType {
  const pass = (): KindPass => ({ spawn: () => pass(), prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
  const kind: ObjectKind = {
    name, stratum: "things", reach: 0, create: async () => pass(), resolve: (c) => c.rect, hit: () => "content",
    record: (_g, c) => { drawn.push({ ...c.props }); return {}; },
    theme: () => ({ blue: "#2040ff", red: "#e02020" }),
    choiceSwatches: (look, desk) => {
      if (throws.colours) throw new Error("no colours today");
      const l = look as { blue: string; red: string };
      return { "ink.blue": l.blue, "ink.red": l.red, "ink.own": "#ffffff", "tint.blue": l.blue, "tint.red": `rgb(${desk.ground.length})`, "other.blue": "#000000" };
    },
    open: { extent: (c) => c.rect, tools: TOOLS },
    ...over,
  };
  return defineObject({ type: `shown.${name}`, version: 1, props: { ink: p.string({ default: "blue" }), lit: p.boolean({ default: false }) }, kind, menu: [INK] });
}

describe("a kind's colours on its acts' choices (petition I67)", () => {
  afterEach(() => { throws.colours = false; drawn.length = 0; vi.restoreAllMocks(); });

  it("`swatched` fills a choice that says no swatch of its own, by `<act>.<choice>` — and is the very array when nothing is filled", () => {
    expect(swatched("ink", undefined, { "ink.blue": "#2040ff" })).toBeUndefined();
    expect(swatched("ink", INKS, { "ink.blue": "#2040ff", "ink.own": "#ffffff" })).toEqual([{ id: "blue", label: "Blue", swatch: "#2040ff" }, INKS[1], INKS[2]]);
    expect(swatched("ink", INKS, { "tint.blue": "#2040ff" })).toBe(INKS);
    expect(swatched("ink", INKS, { "ink.blue": "" })).toBe(INKS);
  });

  it("the anchor carries them, for the selection's acts and the held tools' alike; a `choiceSwatches` that throws leaves the choices as said, told once, never a strike", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = await mountLayer([sheet("colours")]);
    try {
      const e = d.ce.ops.spawnWidget("shown.colours", { x: 300, y: 200, w: 80, h: 80, undoable: false });
      d.toSleep();
      d.ce.ops.setSelection([e], "replace");
      d.toSleep();
      const ink = () => d.handle.selection.anchor().menu?.find((m) => m.id === "ink")?.choices;
      expect(ink()).toEqual([{ id: "blue", label: "Blue", swatch: "#2040ff", current: true }, { id: "red", label: "Red", swatch: "#e02020" }, INKS[2]]);
      d.ce.ops.open(e);
      d.toSleep();
      const tools = () => d.handle.selection.anchor().held?.tools ?? [];
      expect(tools().find((t) => t.id === "tint")?.choices).toEqual([{ id: "blue", label: "Blue", swatch: "#2040ff" }, { id: "red", label: "Red", swatch: "rgb(3)" }, INKS[2]]);
      throws.colours = true;
      for (let i = 0; i < 4; i++) expect(tools().find((t) => t.id === "tint")?.choices).toEqual(INKS);
      expect(said.mock.calls.filter((c) => String(c[0]).includes("`choiceSwatches` threw"))).toHaveLength(1);
      expect(d.handle.status()).toEqual({ state: "ready" });
    } finally { d.dispose(); }
  });

  it("a held switch carries `pressed`, on and off; a held Undo is disabled while the document has no step to undo", async () => {
    const d = await mountLayer([sheet("switch")]);
    try {
      const e = d.ce.ops.spawnWidget("shown.switch", { x: 300, y: 200, w: 80, h: 80, undoable: false });
      d.toSleep();
      d.ce.ops.open(e);
      d.toSleep();
      const slot = (id: string) => d.handle.selection.anchor().held?.tools.find((t) => t.id === id);
      expect(slot("lamp")).toEqual({ id: "lamp", label: "Lamp", kind: "action", pressed: false });
      expect(slot("undo")).toEqual({ id: "undo", label: "Undo", kind: "action", enabled: false });
      expect(d.ce.ops.useHeldTool("undo")).toBe(false);
      expect(d.ce.ops.useHeldTool("lamp")).toBe(true);
      d.toSleep();
      expect(slot("lamp")).toEqual({ id: "lamp", label: "Lamp", kind: "action", pressed: true });
      expect(slot("undo")).toEqual({ id: "undo", label: "Undo", kind: "action" });
    } finally { d.dispose(); }
  });
});

describe("an object TRIED ON (petition I68)", () => {
  afterEach(() => { drawn.length = 0; });

  it("is drawn with the named props from the next frame, the sleeping desk woken for it; the world, the history and the anchor say nothing of it; taken off, it is drawn as it is — on the desk and in hand", async () => {
    const d = await mountLayer([sheet("tried")]);
    try {
      const e = d.ce.ops.spawnWidget("shown.tried", { x: 300, y: 200, w: 80, h: 80, undoable: false });
      const other = d.ce.ops.spawnWidget("shown.tried", { x: 500, y: 200, w: 80, h: 80, undoable: false });
      d.toSleep();
      d.ce.ops.setSelection([e], "replace");
      d.toSleep();
      const anchor = JSON.stringify(d.handle.selection.anchor());
      drawn.length = 0;
      d.handle.tryOn([e], { ink: "red" });
      expect(d.step()).toBeDefined();
      expect(drawn.filter((x) => x.ink === "red")).toHaveLength(1);   // that object's record alone, the other's not remade in red
      expect(d.ce.world.isAlive(other)).toBe(true);
      d.toSleep();
      expect(JSON.stringify(d.handle.selection.anchor())).toBe(anchor);   // its acts still mark the ink it is ON
      expect(d.ce.docs.current()?.store.canUndo()).toBe(false);
      drawn.length = 0;
      d.handle.tryOn([], null);
      d.step();
      expect(drawn.some((x) => x.ink === "blue")).toBe(true);
      expect(drawn.some((x) => x.ink === "red")).toBe(false);
      // in hand, the same door
      d.ce.ops.open(e);
      d.toSleep();
      drawn.length = 0;
      d.handle.tryOn([e], { ink: "red" });
      d.step();
      expect(drawn.some((x) => x.ink === "red")).toBe(true);
      d.handle.tryOn([e], null);
      drawn.length = 0;
      d.step();
      expect(drawn.some((x) => x.ink === "red")).toBe(false);
    } finally { d.dispose(); }
  });
});
