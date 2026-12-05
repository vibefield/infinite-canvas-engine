// Assemble the tray pass's programs from the host's shader text — the browser's generated module, the Node oracle's files on
// disk; byte-identical either way. The kit brings, by name (kit/wgsl.ts), the view block's struct (`MatUniforms`), the card's
// primitives and the mat's light — `shade_mat`, `night_mat`, the colour chain; the tray's own record, module and entry follow.
// The tray is ENGINE CHROME, not a kind (design-016 K-L6 — it stays in desk): its entry binds its OWN block of that struct,
// never a slot's (tray/pass.ts says why).
//
// Petition I64: a second program, the WALNUT board's, made beside the hardboard's when the mount asks for it. It is a TEXT of its own
// and never a branch in the hardboard's: the device's compiler reorders float arithmetic by what stands around it (src/shaders.ts, the
// light's text), so a host that asks for no walnut compiles the hardboard's program as it always was, token for token. The walnut's is
// the hardboard's with the wood laid in — its record beside the tray's, wood.wgsl after tray.wgsl (whose carry, outline, blur and
// colour law it calls by name), and its entry the hardboard's, token for token (the layout's bindings and the drawer's quads, `vs` and
// `vs_veil`), followed by the walnut's own block, its carved names' (I64-c — their record, `TrayName`) and its entries.

import type { ComposeOptions } from "../engine/shader";
import { kitWgsl, type ShaderText } from "../kit/wgsl";
import { TrayNameStruct, TrayUniforms, WoodUniforms } from "./layout";

/** The tray's own shader files (the kit's pieces come by name): the hardboard's module and entry, the walnut's (I64). */
export const TRAY_SHADER_FILES = { tray: "tray/tray.wgsl", trayPass: "tray/tray-pass.wgsl", wood: "tray/wood.wgsl", woodPass: "tray/wood-pass.wgsl" } as const;

/** The walnut's entry (I64): the hardboard's entry text, token for token, then the walnut's — one part, named for both files. */
export const WALNUT_ENTRY = "tray/tray-pass.wgsl + tray/wood-pass.wgsl";

/**
 * The tray pass's programs: the hardboard's — the kit's view · sdf · light, then the tray's record, module and entry — and, when the
 * mount asked for it (petition I64), the WALNUT board's beside it.
 */
export type TrayShaders = ComposeOptions & { readonly walnut?: ComposeOptions };

/** The tray's programs from a host's shader text: the hardboard's always, the walnut's when `walnut` (a mount that names that board). */
export function trayShaders(text: ShaderText, opts: { readonly walnut?: boolean } = {}): TrayShaders {
  const t = text(TRAY_SHADER_FILES);
  const board = kitWgsl(["view", "sdf", "light"], {
    structs: [TrayUniforms],
    modules: [{ label: "tray/tray.wgsl", text: t.tray }],
    entry: { label: "tray/tray-pass.wgsl", text: t.trayPass },
  }, text);
  if (opts.walnut !== true) return board;
  const walnut = kitWgsl(["view", "sdf", "light"], {
    structs: [TrayUniforms, WoodUniforms, TrayNameStruct],
    modules: [{ label: "tray/tray.wgsl", text: t.tray }, { label: "tray/wood.wgsl", text: t.wood }],
    entry: { label: WALNUT_ENTRY, text: `${t.trayPass}\n${t.woodPass}` },
  }, text);
  return { ...board, walnut };
}
