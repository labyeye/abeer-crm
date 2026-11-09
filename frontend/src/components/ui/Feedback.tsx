import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

type Item =
  | { kind: "success" | "error"; message: string }
  | { kind: "confirm"; message: string; resolve: (ok: boolean) => void };

let push: ((i: Item) => void) | null = null;

/** Show a centred success / error modal that closes itself. */
export const notify = {
  success: (message: string) => push?.({ kind: "success", message }),
  error: (message: string) => push?.({ kind: "error", message }),
};

/** Centred confirm modal. Resolves true on OK, false on Cancel. */
export const confirmAction = (message: string) =>
  new Promise<boolean>((resolve) => {
    if (!push) return resolve(true);
    push({ kind: "confirm", message, resolve });
  });

export default function FeedbackHost() {
  const [item, setItem] = useState<Item | null>(null);

  useEffect(() => {
    push = setItem;
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (!item || item.kind === "confirm") return;
    const t = setTimeout(
      () => setItem(null),
      item.kind === "error" ? 3500 : 1800,
    );
    return () => clearTimeout(t);
  }, [item]);

  if (!item) return null;
  const close = (ok: boolean) => {
    if (item.kind === "confirm") item.resolve(ok);
    setItem(null);
  };
  const Icon =
    item.kind === "success"
      ? CheckCircle2
      : item.kind === "error"
        ? XCircle
        : AlertTriangle;
  const color =
    item.kind === "success"
      ? "text-green-500"
      : item.kind === "error"
        ? "text-red-500"
        : "text-amber-500";

  return (
    <div
      className="fixed inset-0 bg-black/50 z-[10000] flex items-center justify-center p-4"
      onClick={() => item.kind !== "confirm" && setItem(null)}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <Icon className={`w-14 h-14 mx-auto mb-3 ${color}`} />
        <p className="text-gray-800 font-medium mb-1">
          {item.kind === "confirm"
            ? "Please confirm"
            : item.kind === "success"
              ? "Success"
              : "Error"}
        </p>
        <p className="text-sm text-gray-600 mb-4 break-words">{item.message}</p>
        {item.kind === "confirm" && (
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => close(false)}
              className="px-5 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              autoFocus
              onClick={() => close(true)}
              className="px-5 py-2 rounded-lg bg-primary text-white hover:opacity-90"
            >
              Confirm
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
