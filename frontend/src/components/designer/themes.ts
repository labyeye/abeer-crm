import { DocDesign } from "./DesignedDocument";
import { BlockEdit, FoundBlock } from "./blocks";

export type Theme = { name: string; main: string; onMain: string; soft: string; line: string };
export const THEMES: Theme[] = [
  { name: "Navy", main: "#1f3a5f", onMain: "#ffffff", soft: "#eef3f9", line: "#b4c3d6" },
  { name: "Teal", main: "#2c6970", onMain: "#ffffff", soft: "#ebf4f3", line: "#aecbc8" },
  { name: "Maroon", main: "#7a2432", onMain: "#ffffff", soft: "#faf0f1", line: "#dbbcc1" },
  { name: "Black", main: "#111111", onMain: "#ffffff", soft: "#f3f3f3", line: "#c4c4c4" },
  { name: "Light", main: "#e9edf1", onMain: "#111111", soft: "#ffffff", line: "#d3d9df" },
];

/** Recolours the whole document in one step; positions and wording stay. */
export function applyTheme(design: DocDesign, theme: Theme, blocks: FoundBlock[]): DocDesign {
  const next = { ...design.blocks };
  const set = (key: string, edit: BlockEdit) => { next[key] = { ...next[key], ...edit }; };
  set("page", { borderColor: theme.line });
  for (const b of blocks) {
    if (b.key === "title") set(b.key, { color: theme.name === "Light" ? theme.onMain : theme.main });
    if (b.key === "table-head") set(b.key, { fill: theme.main, color: theme.onMain });
    if (b.key === "table-body") set(b.key, { stripe: theme.soft });
    if (b.key.startsWith("box:") && b.label !== "Header") {
      const filled = !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(b.el).backgroundColor);
      if (filled) set(b.key, { fill: theme.soft });
    }
  }
  return { ...design, blocks: next };
}
