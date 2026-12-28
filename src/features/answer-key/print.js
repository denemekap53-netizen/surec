// Cevap anahtarı yazdırma
import { $, escapeHtml, showAlert } from "../../lib/dom.js";
import { state } from "../../state.js";

export function initAnswerKeyPrint() {
  $("btnPrintAnswerKey")?.addEventListener("click", () => {
    if (!state.currentAnswerKeyRows.length) {
      showAlert($("answerKeyMsg"), "Yazdırılacak cevap anahtarı bulunamadı.");
      return;
    }
    const examId = $("answerKeyExamSelect")?.value;
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const examTitle = exam ? `${exam.sinav_adi || exam.name || "Sınav"} (${exam.tur || exam.sinav_turu || exam.exam_type || "TYT"})` : "Cevap Anahtarı";
    const rowsHtml = state.currentAnswerKeyRows.map((r) => `
      <tr>
        <td style="text-align:center;font-family:monospace;">${escapeHtml(r.q_no)}</td>
        <td>${escapeHtml(r.ders || "-")}</td>
        <td style="font-family:monospace;">${escapeHtml(r.col_name || "-")}</td>
        <td style="text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(r.ans_a || "-")}</td>
        <td style="font-family:monospace;">${escapeHtml(r.match_a || "-")}</td>
        <td style="text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(r.ans_b || "-")}</td>
        <td>${escapeHtml(r.kazanim || "-")}</td>
      </tr>
    `).join("");

    const win = window.open("", "_blank");
    if (!win) {
      showAlert($("answerKeyMsg"), "Yazdırma penceresi açılamadı. Tarayıcı pop-up engelleyicisini kontrol edin.");
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(examTitle)} - Cevap Anahtarı</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 16px; }
  h1 { font-size: 16px; margin: 0 0 4px 0; }
  p { font-size: 11px; color: #475569; margin: 0 0 12px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  @media print { @page { size: A4 portrait; margin: 10mm; } body { margin: 0; } }
</style>
</head>
<body>
<h1>${escapeHtml(examTitle)} — Cevap Anahtarı</h1>
<p>Oluşturulma: ${escapeHtml(new Date().toLocaleDateString("tr-TR"))} · Toplam Soru: ${state.currentAnswerKeyRows.length}</p>
<table>
  <thead>
    <tr>
      <th style="text-align:center;width:60px;">Soru No</th>
      <th>Ders</th>
      <th>Sütun Adı</th>
      <th style="text-align:center;width:90px;">Doğru (A)</th>
      <th>A Grubu Karşılığı</th>
      <th style="text-align:center;width:90px;">Doğru (B)</th>
      <th>Kazanım</th>
    </tr>
  </thead>
  <tbody>${rowsHtml}</tbody>
</table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  });
}
