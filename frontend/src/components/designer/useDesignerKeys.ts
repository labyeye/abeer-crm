import { useEffect, useRef } from "react";

type Actions = {
  undo: () => void; redo: () => void; remove: () => void; duplicate: () => void;
  nudge: (dx: number, dy: number) => void; clear: () => void;
};

/** Usual editor shortcuts; ignored while typing in a field. */
export function useDesignerKeys(actions: Actions) {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      const a = latest.current, mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase();
      const step = e.shiftKey ? 10 : 1;
      const arrows: Record<string, [number, number]> = {
        arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step],
      };
      if (mod && key === "z") (e.shiftKey ? a.redo : a.undo)();
      else if (mod && key === "y") a.redo();
      else if (mod && key === "d") a.duplicate();
      else if (mod) return;
      else if (key === "delete" || key === "backspace") a.remove();
      else if (key === "escape") a.clear();
      else if (arrows[key]) a.nudge(...arrows[key]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
