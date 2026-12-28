// Açık / koyu tema
import { $ } from "./dom.js";

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const label = theme === "dark" ? "Açık Tema" : "Koyu Tema";
  if ($("themeToggleAuth")) $("themeToggleAuth").textContent = label;
  if ($("themeToggleApp")) $("themeToggleApp").textContent = label;
}

export function initTheme() {
  applyTheme("dark");

  applyTheme("dark");

  ["themeToggleAuth", "themeToggleApp"].forEach((id) => {
    $(id)?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  });
}
