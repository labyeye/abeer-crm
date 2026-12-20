// Category colors are shared across tables so the same label stays recognizable.
export function categoryBadgeClass(value?: string): string {
  const label = (value || "").toLowerCase();
  let tone = "neutral";
  if (/diesel|petrol|toll|fuel|travel|transport|driver|vehicle/.test(label)) tone = "amber";
  else if (/mobile|electric|utility|internet|phone|power/.test(label)) tone = "teal";
  else if (/website|social|media|software|digital/.test(label)) tone = "blue";
  else if (/stationery|print|camera|lens|light|equipment|audio/.test(label)) tone = "purple";
  else if (/credit|bank|payment|adjustment|settlement|finance/.test(label)) tone = "rose";
  return `crm-category-pill crm-pill-${tone}`;
}
