import "/public/style.css";
import { init } from "./index.js";

const boot = async () => {
  const handle = await init({ canvas: "#gl", fit: "window" });
  if (typeof window !== "undefined") {
    window.scrollTo(0, 0);
  }
  return handle;
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
