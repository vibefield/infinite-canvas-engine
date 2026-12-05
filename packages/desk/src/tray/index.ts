// The pegboard tray (design-017; K3) — its pure halves for a host and a rig: the drawer's geometry and curve, the lattice's CPU
// mirror (the cell of a point, the carry), the flux's pins and state, what the pass laid. (The pass itself, its frame inputs and its
// shader set ride ground.ts's exports; the handle's door is host/layer.ts's `DeskTrayDoor`.)
export { band, bleeds, DRAWER, drawerLay, type DrawerRect, drawerRect, drawerSize, scrollRange, shapeOf, slideEase, type TrayOptions, type TrayShape, WOOD_DRAWER } from "./drawer";
export { carry, cellOf, DRILL, holeCentre, holeSdf, PEG, type PegCell, type PegPoint, pointAt, punched } from "./lattice";
// petition I64: the walnut board's CPU half — its look and bands, the carried lattice, the wood, the drill's law and a hole's floor
export { WALNUT_LOOK, type WoodBand, type WoodBands, type WoodHole, type WoodLook, type WoodY, woodAt, woodBands, woodDrilled, woodHole, woodHoleShade, woodY } from "./wood";
// petition I64-c: the carved names — their numbers and look, the face, the raster seam and its key, the atlas's packing, where a name sits, the boxes holes keep off
// (a name's, and I64-f's host clear rects), the carved colour
export { carvedAt, clearKeepOut, type KeepOut, NAME, NAME_LOOK, type NameCell, nameFont, nameKeepOut, type NameMeasure, type NameRaster, type NamesAtlas, namesOf, packNames, type PlacedName, TRAY_NAMES } from "./names";
export type { TrayFacts, TrayFluxState, TrayPin } from "./flux";
export type { TrayLaid } from "./pass";
