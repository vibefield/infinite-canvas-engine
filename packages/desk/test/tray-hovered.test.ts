// @vitest-environment node
// THE HOVERED SPECIMEN (petition I64, slice I64-e — `anchor().hovered`): the anchor says which specimen the pointer is over and where
// it is drawn, as it says `focused` — its type and its object as the last frame drew it — so a host draws its chip from it; null with
// none under the pointer, or the drawer shut. Published as `focused` is, after each frame that moved it (`subscribe`). The layer on the
// fake device over objects of the test's own; the pointer through the engine's own ingest.
import { NO_MODS, p } from "@ice/core";
import { describe, expect, it } from "vitest";
import type { KindPass } from "../src/kind";
import type { ObjectKind, ObjectRect } from "../src/kinds/world";
import { defineObject } from "../src/object";
import { mountLayer } from "./layer-mount";

const pass = (): KindPass => ({ spawn: () => pass(), prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
const SHEET: ObjectKind<ObjectRect, object> = {
  name: "i64e-sheet", stratum: "things", reach: 0, create: async () => pass(), resolve: (c) => c.rect, record: () => ({}),
  hit: (G, x, y) => (Math.abs(x - G.cx) <= G.w / 2 && Math.abs(y - G.cy) <= G.h / 2 ? "content" : null),
};
const SHEETS = [0, 1].map((i) =>
  defineObject({
    type: `i64e.sheet${i}`, version: 1, props: { word: p.string({ default: "" }) }, size: { w: 160, h: 120 }, kind: SHEET,
    tray: { label: `S${i}`, category: "a", order: i, hang: { w: 110, h: 110, accessory: "hook", pegs: [[0, -0.5]] } },
  }),
);

describe("the hovered specimen (petition I64-e)", () => {
  it("is the specimen under the pointer, where the last frame drew its object — told through subscribe; off it, or the drawer shut, null", async () => {
    const m = await mountLayer(SHEETS);
    try {
      // the test's own clock, a frame each step: the drawer's slide (340 ms) runs out
      let clock = performance.now();
      const settle = (n = 40): void => { for (let i = 0; i < n; i++) { clock += 16; m.ce.engine.step(clock); } };
      settle();
      m.handle.tray.open();
      settle();
      const hovered = () => m.handle.tray.anchor().hovered;
      expect(hovered()).toBeNull();
      const [seen] = m.handle.tray.state().specimens;
      if (seen === undefined) throw new Error("no specimen drawn");
      let told = 0;
      const stop = m.handle.tray.subscribe(() => { told += 1; });
      const move = (x: number, y: number): void => { m.ce.stack.queue.enqueue({ kind: "move", pointerId: "mouse", device: "mouse", screenX: x, screenY: y, buttons: 0, mods: NO_MODS }); settle(); };
      /** The specimen's object as the last frame drew it (the hover lifts it). */
      const drawn = (type: string) => { const f = m.handle.tray.state().specimens.find((q) => q.type === type); return f === undefined ? null : { x0: f.object.x0, y0: f.object.y0, x1: f.object.x1, y1: f.object.y1 }; };
      move((seen.object.x0 + seen.object.x1) / 2, (seen.object.y0 + seen.object.y1) / 2);
      expect(hovered()).toEqual({ id: seen.type, rect: drawn(seen.type) });
      expect(hovered()?.rect).not.toBeNull();
      expect(told).toBeGreaterThan(0);
      // off every specimen, on the board's face under its header: none
      const drawer = m.handle.tray.anchor().drawer;
      move((drawer?.x ?? 0) + 2, (drawer?.header.y ?? 0) + (drawer?.header.h ?? 0) + 2);
      expect(hovered()).toBeNull();
      // over it again, then the drawer shut: none
      move((seen.object.x0 + seen.object.x1) / 2, (seen.object.y0 + seen.object.y1) / 2);
      expect(hovered()?.id).toBe(seen.type);
      m.handle.tray.close();
      settle();
      expect(hovered()).toBeNull();
      stop();
    } finally { m.dispose(); }
  });
});
