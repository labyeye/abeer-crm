import { useEffect } from "react";

// The app has many hand-rolled dropdown panels (absolute, max-h, overflow-y-auto
// list of <button>s). Rather than edit each one, add a type-to-filter box to
// every such panel as it mounts. Panels that already have an input are skipped.
const enhance = (panel: HTMLElement) => {
  if (panel.dataset.searchAdded) return;
  const c = panel.classList;
  if (!c.contains("absolute") || !c.contains("overflow-y-auto")) return;
  if (![...c].some((k) => k.startsWith("max-h-"))) return;
  const items = [...panel.children].filter((e) => e.tagName === "BUTTON");
  if (items.length < 3 || panel.querySelector("input")) return;
  if (panel.parentElement?.querySelector(":scope > input")) return;
  panel.dataset.searchAdded = "1";

  const input = document.createElement("input");
  input.placeholder = "Type to search...";
  input.className =
    "sticky top-0 z-10 w-full px-3 py-2 text-sm border-b border-gray-200 outline-none bg-white";
  input.addEventListener("input", () => {
    const s = input.value.trim().toLowerCase();
    [...panel.children].forEach((el) => {
      if (el !== input && el.tagName === "BUTTON")
        (el as HTMLElement).style.display =
          !s || (el.textContent || "").toLowerCase().includes(s) ? "" : "none";
    });
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = [...panel.children].find(
      (el) =>
        el.tagName === "BUTTON" && (el as HTMLElement).style.display !== "none",
    ) as HTMLElement | undefined;
    first?.click();
  });
  panel.prepend(input);
  input.focus();
};

export const useDropdownSearch = () => {
  useEffect(() => {
    const scan = (n: Node) => {
      if (!(n instanceof HTMLElement)) return;
      enhance(n);
      n.querySelectorAll<HTMLElement>("div.absolute.overflow-y-auto").forEach(
        enhance,
      );
    };
    const obs = new MutationObserver((ms) =>
      ms.forEach((m) => m.addedNodes.forEach(scan)),
    );
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
};
