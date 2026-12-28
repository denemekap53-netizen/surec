// Özel onay penceresi (alert/confirm yerine)
import { $ } from "./dom.js";

export function customConfirm(message) {
  return new Promise((resolve) => {
    const modal = $("confirmActionModal");
    const txt = $("confirmActionText");
    const yesBtn = $("btnConfirmActionYes");
    const noBtn = $("btnConfirmActionNo");
    if (!modal || !txt || !yesBtn || !noBtn) { resolve(false); return; }
    txt.textContent = message;
    modal.classList.remove("hidden");
    const cleanup = (val) => {
      modal.classList.add("hidden");
      yesBtn.removeEventListener("click", onYes);
      noBtn.removeEventListener("click", onNo);
      resolve(val);
    };
    const onYes = () => cleanup(true);
    const onNo = () => cleanup(false);
    yesBtn.addEventListener("click", onYes);
    noBtn.addEventListener("click", onNo);
  });
}
