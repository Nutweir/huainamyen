import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import { router } from "./router";
import "./styles/diary.css";
import "./styles/main.css";

createApp(App).use(createPinia()).use(router).mount("#app");

// a page opened before a deploy asks for route code that has since been replaced: reload once (see index.html)
addEventListener("vite:preloadError", e => {
  const reload = (window as unknown as { __staleReload?: () => void }).__staleReload;
  if (reload) { e.preventDefault(); reload(); }
});
