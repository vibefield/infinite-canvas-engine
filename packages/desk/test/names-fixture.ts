// A NAME RASTER WITH NO DOM (petition I64's tests, slice I64-c): each letter of a label a solid block, 4 CSS px wide and 7 tall, 2 px
// apart, centred on the name's middle — deterministic coverage (0 or 255, edges on whole texels), so the carved names on Dawn are held
// to the CPU twin exactly, and a unit test sees what the pass is handed. Its cells are stacked one under another (its own packing): it
// stands in for a host's raster (the browser's canvas, `nameRaster`), never for the desk's arithmetic.
import type { NameCell, NameRaster, NamesAtlas } from "../src/tray/names";

/** One letter's block, CSS px. */
export const BLOCK = { w: 4, h: 7, gap: 2 } as const;
/** Texels of air round each cell. */
const AIR = 2;

/** A label's width, CSS px: its letters' blocks and the gaps between them. */
export const blockWidth = (label: string): number => [...label].length * (BLOCK.w + BLOCK.gap) - BLOCK.gap;

/** The atlas of `labels` (each once) at `ratio` (a whole number of texels a CSS px). */
export function blockAtlas(labels: readonly string[], ratio: number): NamesAtlas {
  const distinct = [...new Set(labels)];
  const cells = new Map<string, NameCell>();
  let width = 1;
  let y = 0;
  for (const label of distinct) {
    const w = blockWidth(label) * ratio + 2 * AIR;
    const h = 12 * ratio + 2 * AIR;
    cells.set(label, { x: 0, y, w, h, ax: w / 2, ay: h / 2, width: blockWidth(label) });
    width = Math.max(width, w);
    y += h;
  }
  const height = Math.max(1, y);
  const bytes = new Uint8Array(width * height);
  for (const [label, c] of cells) {
    const x0 = c.x + c.ax - (blockWidth(label) * ratio) / 2;
    const y0 = c.y + c.ay - Math.floor((BLOCK.h * ratio) / 2);
    for (let k = 0; k < [...label].length; k++) {
      for (let j = 0; j < BLOCK.h * ratio; j++) {
        for (let i = 0; i < BLOCK.w * ratio; i++) bytes[(y0 + j) * width + x0 + k * (BLOCK.w + BLOCK.gap) * ratio + i] = 255;
      }
    }
  }
  return { width, height, ratio, bytes, cells };
}

/** A raster of blocks: the same atlas while the labels and the ratio stand; what it was asked, in order. */
export function blockRaster(): NameRaster & { readonly asked: { readonly labels: readonly string[]; readonly ratio: number }[] } {
  const asked: { labels: readonly string[]; ratio: number }[] = [];
  let key = "";
  let made: NamesAtlas | null = null;
  return {
    asked,
    atlas(labels, ratio) {
      asked.push({ labels: [...labels], ratio });
      const k = `${ratio}|${labels.join("\n")}`;
      if (made === null || k !== key) { key = k; made = blockAtlas(labels, ratio); }
      return made;
    },
  };
}
