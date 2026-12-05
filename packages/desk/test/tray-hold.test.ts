// @vitest-environment node
// A HELD SET at the desk's door (petition I64, slice I64-d — `handle.tray.only(types, { hold: true })`, core's `setTrayOnly` beside
// it): a host holds a set while it searches — one that hangs nothing (an empty list, types the frame does not hang) shows an EMPTY face
// instead of being dropped and showing every object; `anchor().only` says it ([] for the empty one), the category reads "", `focus`
// walks what hangs (nothing: ""); clearing it shows every object. A set asked without the hold keeps the drop rule (an empty list
// clears). The hold is a boolean, refused by its name otherwise. The layer mounted on the fake device over objects of the test's own.
import { p } from "@ice/core";
import { describe, expect, it } from "vitest";
import type { KindPass } from "../src/kind";
import type { ObjectKind, ObjectRect } from "../src/kinds/world";
import { defineObject } from "../src/object";
import { mountLayer } from "./layer-mount";

const pass = (): KindPass => ({ spawn: () => pass(), prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
const SHEET: ObjectKind<ObjectRect, object> = {
  name: "i64d-sheet", stratum: "things", reach: 0, create: async () => pass(), resolve: (c) => c.rect, record: () => ({}),
  hit: (G, x, y) => (Math.abs(x - G.cx) <= G.w / 2 && Math.abs(y - G.cy) <= G.h / 2 ? "content" : null),
};
const SHEETS = (["a", "a", "b"] as const).map((category, i) =>
  defineObject({
    type: `i64d.sheet${i}`, version: 1, props: { word: p.string({ default: "" }) }, size: { w: 160, h: 120 }, kind: SHEET,
    tray: { label: `S${i}`, category, order: i, hang: { w: 110, h: 110, accessory: "hook", pegs: [[0, -0.5]] } },
  }),
);
type Only = (types?: readonly string[] | null, opts?: { readonly hold?: boolean }) => readonly string[] | null;

describe("a held set at the desk's door (petition I64-d)", () => {
  it("stands empty: the face lays nothing, the anchor says [], the category \"\", the focus walks nothing; cleared, every object again", async () => {
    const m = await mountLayer(SHEETS);
    try {
      m.toSleep();
      m.handle.tray.open();
      m.toSleep();
      const only = m.handle.tray.only as unknown as Only;
      expect(m.handle.tray.state().specimens.length).toBe(3);
      m.handle.tray.category("b");
      m.toSleep();
      expect(only([], { hold: true })).toEqual([]);
      m.toSleep();
      expect(m.handle.tray.state().specimens).toEqual([]);
      const a = m.handle.tray.anchor();
      expect([a.only, a.category, a.entries]).toEqual([[], "", 3]);
      expect(m.handle.tray.focus("next")).toBe("");
      expect(only(["i64d.nothing"], { hold: true })).toEqual(["i64d.nothing"]);
      m.toSleep();
      expect(m.handle.tray.state().specimens).toEqual([]);
      expect(only(null)).toBeNull();
      m.toSleep();
      expect(m.handle.tray.state().specimens.length).toBe(3);
      expect(m.handle.tray.anchor().category).toBe("");
    } finally { m.dispose(); }
  });

  it("without the hold keeps the drop rule — an empty list clears, ids that hang nothing are dropped; a hold that is not a boolean is refused by its name", async () => {
    const m = await mountLayer(SHEETS);
    try {
      m.toSleep();
      m.handle.tray.open();
      m.toSleep();
      const only = m.handle.tray.only as unknown as Only;
      expect(only([])).toBeNull();
      expect(only(["i64d.nothing"])).toEqual(["i64d.nothing"]);
      m.toSleep();
      expect(m.handle.tray.anchor().only).toBeNull();
      expect(m.handle.tray.state().specimens.length).toBe(3);
      expect(() => only([], { hold: "yes" } as never)).toThrow(/hold/);
      expect(m.handle.tray.anchor().only).toBeNull();
    } finally { m.dispose(); }
  });
});
