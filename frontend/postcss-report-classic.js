// Keeps reports in their classic (pre–UI refresh) look: every rule in the new
// theme stylesheets skips elements inside `.crm-report-classic`. The guard is
// wrapped in :where(), so it adds no specificity and the rest of the app is
// styled exactly as before.
const THEME_FILES = /crm-(theme|workspace|motion)\.css$/;
const GUARD = ":not(:where(.crm-report-classic, .crm-report-classic *))";

// Insert the guard before a trailing pseudo-element (::before, ::placeholder…).
const guard = (selector) => {
  const m = /(::?(?:before|after|placeholder|marker|selection|backdrop|file-selector-button|first-line|first-letter|-webkit-[\w-]+|-moz-[\w-]+)(?:\([^)]*\))?)+\s*$/i.exec(selector);
  if (!m) return `${selector}${GUARD}`;
  return `${selector.slice(0, m.index)}${GUARD}${selector.slice(m.index)}`;
};

const inKeyframes = (rule) => {
  for (let p = rule.parent; p; p = p.parent) {
    if (p.type === "atrule" && /keyframes$/i.test(p.name)) return true;
  }
  return false;
};

const plugin = () => ({
  postcssPlugin: "report-classic",
  Once(root) {
    const file = root.source?.input?.file || "";
    if (!THEME_FILES.test(file)) return;
    root.walkRules((rule) => {
      if (inKeyframes(rule)) return;
      rule.selectors = rule.selectors.map((s) =>
        /^(html|body|:root)$/i.test(s.trim()) ? s : guard(s),
      );
    });
  },
});
plugin.postcss = true;

export default plugin;
