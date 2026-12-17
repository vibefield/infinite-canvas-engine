// @vitest-environment node
// AN ACT MAY BE A CHOICE (petition I62): what a kind says of its choices is read safely — only what is well-formed is kept, a choice
// with a field that is not one is dropped whole, a throw is told and the act stands as one op — and the choice a host TOOK is held to
// what the act offers NOW: its id among them, and every value the one handed or the field's own, a number finite, within its bounds
// and on its step, a text within its length. `defineWidget` refuses a `choices` that is not a function, and a held tool's on a mode.
import { describe, expect, it } from "vitest";
import { type ActChoice, createCanvasEngine, defineWidget, type HeldToolDef, p, readActChoices, readHeldToolState, takenChoice } from "../src";

const of = (said: unknown) => ({ choices: () => said as readonly ActChoice[] });
const CUSTOM: ActChoice = {
  id: "custom", label: "Custom", fields: [
    { id: "width", label: "Width", kind: "number", value: 1280, min: 320, max: 8192, step: 1 },
    { id: "zoom", label: "Zoom", kind: "number", value: 1, min: 0.5, max: 3, step: 0.1 },
    { id: "agent", label: "User agent", kind: "text", value: "", maxLength: 16, placeholder: "The browser's own" },
  ],
};

describe("an act may be a choice (petition I62)", () => {
  it("readActChoices keeps what is well-formed: ids unique, labels, hints, swatches, groups, the current mark, fields that are fields", () => {
    expect(readActChoices({}, {})).toBeUndefined();
    expect(readActChoices(of(undefined), {})).toBeUndefined();
    expect(readActChoices(of([]), {})).toBeUndefined();
    expect(readActChoices(of("laptop"), {})).toBeUndefined();
    expect(readActChoices(of([
      { id: "laptop", label: "Laptop", hint: "1280 × 800", current: true, group: "devices", extra: 1 },
      { id: "laptop", label: "Laptop again" },                 // a repeated id: the first stands
      { id: "", label: "No id" }, { id: "x", label: "" },     // no id, no label: dropped
      { id: "blue", label: "Deep Blue", swatch: "#2b3c5c", current: "yes", hint: "" },   // a current that is not true, an empty hint: not kept
      CUSTOM,
    ]), {})).toEqual([
      { id: "laptop", label: "Laptop", hint: "1280 × 800", current: true, group: "devices" },
      { id: "blue", label: "Deep Blue", swatch: "#2b3c5c" },
      CUSTOM,
    ]);
  });

  it("a choice with a field that is not one is dropped whole; at most 64 choices are read", () => {
    const bad = (field: unknown) => readActChoices(of([{ id: "c", label: "C", fields: [field] }, { id: "d", label: "D" }]), {});
    expect(bad({ id: "w", label: "W", kind: "number", value: "1" })).toEqual([{ id: "d", label: "D" }]);         // a number's value is a number
    expect(bad({ id: "w", label: "W", kind: "number", value: 1, min: 5, max: 2 })).toEqual([{ id: "d", label: "D" }]);   // bounds crossed
    expect(bad({ id: "w", label: "W", kind: "number", value: 1, step: 0 })).toEqual([{ id: "d", label: "D" }]);
    expect(bad({ id: "t", label: "T", kind: "text", value: "x".repeat(3), maxLength: 2 })).toEqual([{ id: "d", label: "D" }]);
    expect(bad({ id: "t", label: "T", kind: "colour", value: "" })).toEqual([{ id: "d", label: "D" }]);
    expect(readActChoices(of([{ id: "c", label: "C", fields: [] }]), {})).toBeUndefined();   // fields, when said, are some
    expect(readActChoices(of([{ id: "c", label: "C", fields: [
      { id: "w", label: "W", kind: "number", value: 1 }, { id: "w", label: "W2", kind: "number", value: 2 },
    ] }]), {})).toBeUndefined();   // a field's id is unique within its choice
    const many = Array.from({ length: 70 }, (_, i) => ({ id: `c${i}`, label: `C${i}` }));
    expect(readActChoices(of(many), {})).toHaveLength(64);
  });

  it("a `choices` that THROWS is told once a call, and the act stands as one op", () => {
    const told: unknown[] = [];
    expect(readActChoices({ choices: () => { throw new Error("no choices today"); } }, {}, (err) => { told.push(err); })).toBeUndefined();
    expect(told.map(String)).toEqual(["Error: no choices today"]);
  });

  it("takenChoice holds a taken choice to the choices now: its id, and every value in bounds, on its step, within its length", () => {
    const now = readActChoices(of([{ id: "laptop", label: "Laptop" }, CUSTOM]), {});
    expect(takenChoice(now, { id: "phone" })).toBeUndefined();
    expect(takenChoice(undefined, { id: "laptop" })).toBeUndefined();
    expect(takenChoice(now, { id: "laptop", values: { width: 9 } })).toEqual({ id: "laptop" });   // a choice with no fields takes no values
    // the values handed, the others as they stand; a number handed as a field's text is read as one
    expect(takenChoice(now, { id: "custom", values: { width: "1024", agent: "Test/1" } })).toEqual({ id: "custom", values: { width: 1024, zoom: 1, agent: "Test/1" } });
    // 0.1 × 7 is 0.7000000000000001 in floats: on a step of 0.1 from 0.5 all the same
    expect(takenChoice(now, { id: "custom", values: { zoom: 0.1 * 7 } })).toEqual({ id: "custom", values: { width: 1280, zoom: 0.1 * 7, agent: "" } });
    expect(takenChoice(now, { id: "custom", values: { width: 100 } })).toBeUndefined();        // under its floor
    expect(takenChoice(now, { id: "custom", values: { width: 9000 } })).toBeUndefined();       // over its ceiling
    expect(takenChoice(now, { id: "custom", values: { width: 1024.5 } })).toBeUndefined();     // off its step
    expect(takenChoice(now, { id: "custom", values: { zoom: 0.55 } })).toBeUndefined();        // off its step, counted from its min
    expect(takenChoice(now, { id: "custom", values: { width: "" } })).toBeUndefined();         // an empty field is no number
    expect(takenChoice(now, { id: "custom", values: { width: "12px" } })).toBeUndefined();
    expect(takenChoice(now, { id: "custom", values: { agent: "x".repeat(17) } })).toBeUndefined();
    expect(takenChoice(now, { id: "custom", values: { agent: 7 } })).toBeUndefined();          // a text is a string
  });

  it("defineWidget refuses a `choices` that is not a function — and a held tool's on anything but an action", () => {
    expect(() => defineWidget({ type: "ac:bad", menu: [{ id: "a", label: "A", run: () => {}, choices: [] as never }] })).toThrow(/`choices` is a function/);
    expect(() => defineWidget({ type: "ac:mode", object: { name: "m" }, openable: true, heldTools: [{ id: "pen", label: "Pen", kind: "mode", choices: () => [] }] })).toThrow(/on an action/);
    expect(() => defineWidget({ type: "ac:ok", object: { name: "k" }, openable: true, heldTools: [{ id: "device", label: "Device", kind: "action", run: () => {}, choices: () => [] }] })).not.toThrow();
  });
});

// Petition I67 (VibeField's object menus: an act's settings stand side by side on the bar): a choice has its own DRAWING beside its swatch,
// the word on the button that takes its values, and what the object would be under it; a swatch may be a gradient of a few stops; and a
// held action that is a SWITCH says whether it is on, as a menu act's toggle has since I60. Every one optional, each kept only when it is one.
describe("what a bar shows of a choice and a switch (petition I67)", () => {
  it("keeps a choice's drawing, its button's word and what it tries — each when it is one, else dropped alone, the choice standing", () => {
    const PHONE = { path: "M7 3h10v18H7Z" };
    const WHEEL = "conic-gradient(#0a7a74, #4d54b8, #a8285c, #7a6a0c, #0a7a74)";
    expect(readActChoices(of([
      { id: "phone", label: "Phone", glyph: PHONE, tries: { size: { w: 402, h: 874 } } },
      { id: "wheel", label: "By branch", swatch: WHEEL, tries: { props: { colour: "branch", depth: 3, on: true } } },
      { id: "new", label: "New profile", verb: "Create", fields: [{ id: "name", label: "Name", kind: "text", value: "" }] },
      { id: "named", label: "Named", glyph: "gear" },
      // not ones: an empty drawing, a word too long, a size of nothing, props that are not plain values
      { id: "odd", label: "Odd", glyph: { path: " " }, verb: "x".repeat(33), tries: { size: { w: 0, h: 10 }, props: { a: { b: 1 }, c: Number.NaN } } },
      { id: "bare", label: "Bare", glyph: 7, verb: 3, tries: "now" },
    ]), {})).toEqual([
      { id: "phone", label: "Phone", glyph: PHONE, tries: { size: { w: 402, h: 874 } } },
      { id: "wheel", label: "By branch", swatch: WHEEL, tries: { props: { colour: "branch", depth: 3, on: true } } },
      { id: "new", label: "New profile", verb: "Create", fields: [{ id: "name", label: "Name", kind: "text", value: "" }] },
      { id: "named", label: "Named", glyph: "gear" },
      { id: "odd", label: "Odd" },
      { id: "bare", label: "Bare" },
    ]);
    // what the host hands back is the id and the values alone, as before
    expect(takenChoice([{ id: "phone", label: "Phone", glyph: PHONE, tries: { size: { w: 1, h: 1 } } }], { id: "phone" })).toEqual({ id: "phone" });
  });

  it("a held action says `pressed` when it is a switch, true or false; anything else is not kept", () => {
    const tool = (said: unknown): HeldToolDef => ({ id: "seconds", label: "Seconds hand", kind: "action", run: () => {}, state: () => said as never });
    const ctx = { world: undefined as never, entity: 0 as never, props: () => ({}), local: undefined };
    expect(readHeldToolState(tool({ pressed: true }), ctx)).toEqual({ pressed: true });
    expect(readHeldToolState(tool({ pressed: false }), ctx)).toEqual({ pressed: false });
    expect(readHeldToolState(tool({ pressed: "yes" }), ctx)).toBeUndefined();
    expect(readHeldToolState(tool({ pressed: true, enabled: false }), ctx)).toEqual({ enabled: false, pressed: true });
  });

  it("a held tool's `state` reads whether the document has a step to undo, and one to redo, now: an Undo that says it is disabled does nothing", () => {
    const seen: unknown[] = [];
    const UNDO: HeldToolDef = { id: "undo", label: "Undo", kind: "action", run: (api) => { api.undo(); }, state: (c) => { seen.push(c.history); return { enabled: c.history?.undo !== false }; } };
    const SHEET = defineWidget({ type: "i67:sheet", object: { name: "i67" }, props: { n: p.number({ default: 0 }) }, openable: true, heldTools: [UNDO], heldTool: () => "undo" });
    const ce = createCanvasEngine({ widgets: [SHEET] });
    ce.docs.create();
    try {
      const e = ce.ops.spawnWidget("i67:sheet", { x: 0, y: 0, w: 40, h: 40, undoable: false });
      ce.step(16);
      ce.ops.open(e);
      expect(ce.ops.useHeldTool("undo")).toBe(false);
      ce.ops.setWidgetProps(e, { n: 4 });
      ce.step(32);
      expect(ce.ops.useHeldTool("undo")).toBe(true);
      ce.step(48);
      expect(ce.ops.useHeldTool("undo")).toBe(false);
      expect(seen).toEqual([{ undo: false, redo: false }, { undo: true, redo: false }, { undo: false, redo: true }]);
    } finally {
      ce.dispose();
    }
  });
});
