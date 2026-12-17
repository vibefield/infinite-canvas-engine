/**
 * A swatch a host shows (petitions I61, I62): what a host paints a dot with — a CSS colour, or (petition I67) a gradient of a few stops (a
 * wheel of inks, a clock's face) — as a word of at most 240 characters: the kind's own, and nothing here parses it.
 */
export const isSwatch = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 240;
