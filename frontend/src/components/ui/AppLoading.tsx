// The same placeholder is present in index.html before React starts.
const AppLoading = () => (
  <div className={localStorage.getItem("token") ? "" : "boot-guest"} dangerouslySetInnerHTML={{ __html: `<div class="boot-shell" role="status" aria-label="Loading"><aside class="boot-sidebar"><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b></aside><main class="boot-main"><b class="boot-title"></b><div class="boot-cards"><div class="boot-card"><i></i><div><b></b><b></b></div></div><div class="boot-card"><i></i><div><b></b><b></b></div></div><div class="boot-card"><i></i><div><b></b><b></b></div></div><div class="boot-card"><i></i><div><b></b><b></b></div></div></div><div class="boot-panels"><div class="boot-panel"><b></b><i></i></div><div class="boot-panel"><b></b><i></i></div><div class="boot-panel"><b></b><i></i></div><div class="boot-panel"><b></b><i></i></div></div></main></div>` }} />
);

export default AppLoading;
