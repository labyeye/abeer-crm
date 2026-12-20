import React, { useMemo, useState } from "react";

// Drop-in replacement for <select>: same props/<option> children/onChange
// shape, but opens a panel with a type-to-filter box.
type Props = Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "onChange" | "value"
> & {
  value?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
};

const text = (node: React.ReactNode): string =>
  React.Children.toArray(node)
    .map((c) =>
      typeof c === "string" || typeof c === "number"
        ? String(c)
        : React.isValidElement(c)
          ? text((c.props as any).children)
          : "",
    )
    .join("");

const collect = (
  nodes: React.ReactNode,
  out: { value: string; label: string; disabled: boolean }[] = [],
) => {
  React.Children.forEach(nodes, (c) => {
    if (!React.isValidElement(c)) return;
    const p = c.props as any;
    if (c.type === "option") {
      const label = text(p.children);
      out.push({
        value: String(p.value ?? label),
        label,
        disabled: !!p.disabled,
      });
    } else collect(p.children, out); // optgroup / fragment
  });
  return out;
};

export const SearchableSelect = ({
  value,
  onChange,
  children,
  className,
  name,
  required,
  disabled,
  id,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const options = collect(children);
  const current = String(value ?? "");
  const selected = options.find((o) => o.value === current);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s
      ? options.filter((o) => o.label.toLowerCase().includes(s))
      : options;
  }, [q, options]);

  const pick = (v: string) => {
    setOpen(false);
    setQ("");
    const target = { value: v, name } as any;
    onChange?.({ target, currentTarget: target } as any);
  };

  return (
    <div className="relative crm-searchable-picker">
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${className || "w-full px-3 py-2 border border-gray-300 rounded-md bg-white"} text-left truncate`}
      >
        {selected?.label || " "}
      </button>
      {required && (
        <input
          tabIndex={-1}
          required
          value={current}
          onChange={() => {}}
          className="absolute inset-0 opacity-0 pointer-events-none"
        />
      )}
      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className="crm-dropdown-panel absolute left-0 right-0 top-full mt-1 z-[70] bg-white border border-gray-200 rounded-lg shadow-xl max-h-64 overflow-y-auto">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const first = shown.find((o) => !o.disabled);
                  if (first) pick(first.value);
                } else if (e.key === "Escape") setOpen(false);
              }}
              placeholder="Type to search..."
              className="sticky top-0 w-full px-3 py-2 text-sm border-b border-gray-200 outline-none bg-white"
            />
            {shown.map((o) => (
              <button
                type="button"
                key={o.value}
                disabled={o.disabled}
                onClick={() => pick(o.value)}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 disabled:text-gray-300 ${o.value === current ? "bg-primary/10 font-semibold" : ""}`}
              >
                {o.label || " "}
              </button>
            ))}
            {shown.length === 0 && (
              <div className="px-3 py-2 text-sm text-gray-400">No matches</div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
