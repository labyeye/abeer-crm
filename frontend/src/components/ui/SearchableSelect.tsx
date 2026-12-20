import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface Props {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: SelectOption[];
  name?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Drop-in for <select> (same onChange event shape) with a type-to-filter box. */
export default function SearchableSelect({
  value,
  onChange,
  options,
  name = "",
  placeholder = "Select",
  required,
  disabled,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const selected = options.find((o) => o.value === value);
  const shown = options.filter((o) =>
    o.label.toLowerCase().includes(q.toLowerCase()),
  );
  const pick = (v: string) => {
    onChange({
      target: { name, value: v },
    } as React.ChangeEvent<HTMLSelectElement>);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${className || "w-full px-3 py-2 border border-gray-300 rounded-md"} flex items-center justify-between text-left disabled:opacity-60`}
      >
        <span className={`truncate ${selected ? "" : "text-gray-400"}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 shrink-0 text-gray-400" />
      </button>
      {required && (
        <input
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          className="absolute inset-0 opacity-0 pointer-events-none"
        />
      )}
      {open && (
        <div className="crm-dropdown-panel absolute z-[70] mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg">
          <div className="flex items-center gap-2 px-3 py-2 border-b">
            <Search className="w-4 h-4 text-gray-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search..."
              className="w-full text-sm outline-none"
            />
          </div>
          <ul className="max-h-60 overflow-y-auto py-1">
            <li>
              <button
                type="button"
                onClick={() => pick("")}
                className="w-full text-left px-3 py-2 text-sm text-gray-400 hover:bg-gray-50"
              >
                {placeholder}
              </button>
            </li>
            {shown.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  disabled={o.disabled}
                  onClick={() => pick(o.value)}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 disabled:text-red-400 ${o.value === value ? "bg-gray-100 font-medium" : ""}`}
                >
                  {o.label}
                </button>
              </li>
            ))}
            {!shown.length && (
              <li className="px-3 py-2 text-sm text-gray-400">No matches</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
