// The pegboard tray (design-017; K3) — its pure halves for a host and a rig: the drawer's geometry and curve, the lattice's CPU
// mirror (the cell of a point, the carry), the flux's pins and state, what the pass laid. (The pass itself, its frame inputs and its
// shader set ride ground.ts's exports; the handle's door is host/layer.ts's `DeskTrayDoor`.)
export { band, bleeds, DRAWER, drawerLay, type DrawerRect, drawerRect, drawerSize, scrollRange, shapeOf, slideEase, type TrayOptions, type TrayShape, WOOD_DRAWER } from "./drawer";
export { carry, cellOf, DRILL, holeCentre, holeSdf, PEG, type PegCell, type PegPoint, pointAt, punched } from "./lattice";
// petition I64: the walnut board's CPU half — its look and bands, the carried lattice, the wood, the drill's law and a hole's floor
export { WALNUT_LOOK, type WoodBand, type WoodBands, type WoodHole, type WoodLook, type WoodY, woodAt, woodBands, woodDrilled, woodHole, woodHoleShade, woodY } from "./wood";
export type { TrayFacts, TrayFluxState, TrayPin } from "./flux";
export type { TrayLaid } from "./pass";
