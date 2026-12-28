// Analiz raporu yazdırma
import { $, escapeHtml, showAlert } from "../../lib/dom.js";

export function initAnalysisPrint() {
  $("btnPrintAnalysis")?.addEventListener("click", () => {
    const yearText = $("analysisYearFilter")?.selectedOptions?.[0]?.textContent || "Tüm Yıllar";
    const examText = $("analysisExamFilter")?.selectedOptions?.[0]?.textContent || "Tüm Sınavlar";
    const cityText = $("analysisCityFilter")?.selectedOptions?.[0]?.textContent || "Tüm İller";
    const distText = $("analysisDistrictFilter")?.selectedOptions?.[0]?.textContent || "Tüm İlçeler";
    const schoolText = $("analysisSchoolFilter")?.selectedOptions?.[0]?.textContent || "Tüm Okullar";
    const classText = $("analysisClassFilter")?.selectedOptions?.[0]?.textContent || "Tüm Sınıflar";
    const sectionText = $("analysisSectionFilter")?.selectedOptions?.[0]?.textContent || "Tüm Şubeler";

    const filterSummary = [yearText, examText, cityText, distText, schoolText, classText, sectionText].join(" · ");
    const countText = $("anStatCount")?.textContent || "0";
    const dogruText = $("anStatDogru")?.textContent || "0.00";
    const netText = $("anStatNet")?.textContent || "0.00";
    const puanText = $("anStatPuan")?.textContent || "0.00";

    const subjectsHtml = $("anSubjectsBody")?.innerHTML || "";
    const districtHeadHtml = $("anDistrictHead")?.innerHTML || "";
    const districtBodyHtml = $("anDistrictBody")?.innerHTML || "";
    const schoolHeadHtml = $("anSchoolHead")?.innerHTML || "";
    const schoolBodyHtml = $("anSchoolBody")?.innerHTML || "";
    const studentHeadHtml = $("anStudentHead")?.innerHTML || "";
    const studentBodyHtml = $("anStudentBody")?.innerHTML || "";

    const win = window.open("", "_blank");
    if (!win) {
      showAlert($("analysisMsg"), "Yazdırma penceresi açılamadı. Tarayıcı pop-up engelleyicisini kontrol edin.");
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<title>Sınav Analizi Raporu</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 14px; font-size: 11px; }
  h1 { font-size: 16px; margin: 0 0 4px 0; }
  h2 { font-size: 13px; margin: 14px 0 6px 0; }
  .meta { font-size: 10.5px; color: #475569; margin-bottom: 10px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #f8fafc; }
  .kpi-lbl { font-size: 10px; color: #475569; }
  .kpi-val { font-size: 14px; font-weight: 700; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .page-break { page-break-before: always; break-before: page; }
  @media print { @page { size: A4 landscape; margin: 8mm; } body { margin: 0; } }
</style>
</head>
<body>
<h1>Sınav Analizi Raporu</h1>
<div class="meta">Filtreler: ${escapeHtml(filterSummary)} · Tarih: ${escapeHtml(new Date().toLocaleDateString("tr-TR"))}</div>
<div class="kpis">
  <div class="kpi"><div class="kpi-lbl">Katılımcı Sayısı</div><div class="kpi-val">${escapeHtml(countText)}</div></div>
  <div class="kpi"><div class="kpi-lbl">Ortalama Doğru</div><div class="kpi-val">${escapeHtml(dogruText)}</div></div>
  <div class="kpi"><div class="kpi-lbl">Ortalama Net</div><div class="kpi-val">${escapeHtml(netText)}</div></div>
  <div class="kpi"><div class="kpi-lbl">Ortalama Puan</div><div class="kpi-val">${escapeHtml(puanText)}</div></div>
</div>
<h2>Ders Bazlı Ortalama (Doğru / Yanlış / Boş / Net)</h2>
<table>
  <thead>
    <tr><th>Ders</th><th>Doğru Ort.</th><th>Yanlış Ort.</th><th>Boş Ort.</th><th>Net Ort.</th></tr>
  </thead>
  <tbody>${subjectsHtml}</tbody>
</table>
<h2>İlçe Sıralaması</h2>
<table>
  <thead>${districtHeadHtml}</thead>
  <tbody>${districtBodyHtml}</tbody>
</table>
<h2>Okul Sıralaması</h2>
<table>
  <thead>${schoolHeadHtml}</thead>
  <tbody>${schoolBodyHtml}</tbody>
</table>
<h2 class="page-break">Öğrenci Sıralaması</h2>
<table>
  <thead>${studentHeadHtml}</thead>
  <tbody>${studentBodyHtml}</tbody>
</table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  });
}
