// THE NAMES' RASTER in a browser (petition I64, 2026-12-05) — the walnut board's carved names cut with a Canvas 2D on an OffscreenCanvas:
// every hung label in the host's sans (`tray.nameFont`, tray/names.ts `nameFont` — 600 10.5 px at the frame's ratio, tracked 0.25),
// centred on its middle, measured by its ink, packed by the desk's own law (`packNames`) and handed to the pass as an r8 ATLAS — the
// canvas's alpha, as the ink raster hands its coverage (host/ink.ts). One canvas is reused (`willReadFrequently`: the CPU path the
// readback wants); the atlas is the same object while the labels and the ratio stand.
//
// A face is waited for, never stood in for: while the font set says the face is not loaded, `atlas` answers null (the board has no names
// for those frames), asks the set to load it once, and tells `onVersion` when it lands — the desk asks again. Without a canvas (a Node
// host) it cuts nothing: such a host lends a raster of its own (`TRAY_NAMES`).

import { NAME, type NameMeasure, type NameRaster, type NamesAtlas, nameFont, packNames } from "../tray/names";

/** The desk's own sans for the names, when the host names none. */
export const NAME_FAMILY = "system-ui, sans-serif";

export interface NameRasterOptions {
  /** The CSS font family the names are cut in (`tray.nameFont`); absent, `NAME_FAMILY`. */
  readonly family?: string;
  /** The document whose font set the face is loaded in (the window's). */
  readonly document?: Document;
}

type Context = OffscreenCanvasRenderingContext2D;

/** The names' face on a context, at `ratio`: the weight and size, the tracking, centred on its middle. */
function faceOn(g: Context, font: string, ratio: number): void {
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  // the tracking (Canvas 2D's `letterSpacing`, which the desk's tsconfig lib does not declare)
  (g as unknown as { letterSpacing: string }).letterSpacing = `${NAME.tracking * ratio}px`;
}

export function nameRaster(opts: NameRasterOptions = {}): NameRaster {
  const family = opts.family ?? NAME_FAMILY;
  const doc = opts.document ?? (typeof document !== "undefined" ? document : undefined);
  const listeners = new Set<() => void>();
  let key = "";
  let made: NamesAtlas | null = null;
  // the face's load: asked once; `settled` once it resolved or failed (then the canvas draws what the set has)
  let loading = false;
  let settled = false;
  let canvas: OffscreenCanvas | null = null;
  let ctx: Context | null = null;
  const context = (w: number, h: number): Context => {
    if (canvas === null) {
      canvas = new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    } else {
      canvas.width = Math.max(1, w);   // a resize resets the context's state, as a fresh canvas would
      canvas.height = Math.max(1, h);
    }
    if (ctx === null) throw new Error("desk/names: no 2d context on an OffscreenCanvas");
    return ctx;
  };
  return {
    atlas(labels, ratio) {
      if (typeof OffscreenCanvas === "undefined") return null;
      const k = `${ratio}|${labels.join("\n")}`;
      if (made !== null && k === key) return made;
      const font = nameFont(family, ratio);
      if (!settled && doc?.fonts !== undefined && !doc.fonts.check(font)) {
        if (!loading) {
          loading = true;
          const landed = (): void => { settled = true; for (const fn of [...listeners]) fn(); };
          doc.fonts.load(font).then(landed, landed);
        }
        return null;
      }
      const m = context(1, 1);
      faceOn(m, font, ratio);
      const measures: NameMeasure[] = labels.map((label) => {
        const t = m.measureText(label);
        return {
          label, width: t.width / ratio,
          left: Math.ceil(t.actualBoundingBoxLeft), right: Math.ceil(t.actualBoundingBoxRight),
          ascent: Math.ceil(t.actualBoundingBoxAscent), descent: Math.ceil(t.actualBoundingBoxDescent),
        };
      });
      const packed = packNames(measures, ratio);
      const g = context(packed.width, packed.height);
      faceOn(g, font, ratio);
      g.clearRect(0, 0, packed.width, packed.height);
      g.fillStyle = "white";   // coverage only: the alpha is what is read
      for (const [label, c] of packed.cells) g.fillText(label, c.x + c.ax, c.y + c.ay);
      const img = g.getImageData(0, 0, packed.width, packed.height).data;
      const bytes = new Uint8Array(packed.width * packed.height);
      for (let i = 0; i < bytes.length; i++) bytes[i] = img[i * 4 + 3] as number;
      key = k;
      made = { width: packed.width, height: packed.height, ratio, bytes, cells: packed.cells };
      return made;
    },
    onVersion(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
}
