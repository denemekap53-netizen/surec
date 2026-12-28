// DOM yardımcıları ve uyarı kutuları

export const $ = (id) => document.getElementById(id);

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function showAlert(el, msg, isOk = false) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove(
    "hidden",
    "border-rose-500/40", "bg-rose-500/10", "text-rose-400",
    "border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400"
  );
  if (isOk) {
    el.classList.add("border-emerald-500/40", "bg-emerald-500/10", "text-emerald-400");
  } else {
    el.classList.add("border-rose-500/40", "bg-rose-500/10", "text-rose-400");
  }
}

export function hideAlert(el) {
  if (!el) return;
  el.classList.add("hidden");
  el.textContent = "";
}
