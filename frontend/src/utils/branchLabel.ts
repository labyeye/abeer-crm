export function distinctBranchCode(name?: string | null, code?: string | null): string {
  const clean = (value?: string | null) => (value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  return clean(code) && clean(code) !== clean(name) ? (code || "").trim() : "";
}
