// Örnek Excel şablonu indirme
import { AYT_SUBJECTS, TYT_SUBJECTS } from "../../constants/subjects.js";
import { $, showAlert } from "../../lib/dom.js";
import { state } from "../../state.js";

export function initResultTemplate() {
  $("btnDownloadTemplate")?.addEventListener("click", async () => {
    const XLSX = await import("xlsx").catch(() => null);
    if (!XLSX) {
      showAlert($("resultMsg"), "Excel kütüphanesi yüklenemedi.");
      return;
    }
    const examId = $("resultUploadExamSelect")?.value;
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const type = String(exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const subjects = type === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;

    const studentRow1 = {
      "Kurum Kodu": "123456",
      "Öğrenci No": "101",
      "Ad Soyad": "Ali Yılmaz",
      "Sınıf": "12A",
      "Kitapçık": "A"
    };
    const studentRow2 = {
      "Kurum Kodu": "654321",
      "Öğrenci No": "205",
      "Ad Soyad": "Ayşe Demir",
      "Sınıf": "12B",
      "Kitapçık": "A"
    };

    const opts = ["A", "B", "C", "D", "E"];
    const keyListRows = [];
    let qGlobalNo = 1;

    subjects.forEach((s) => {
      for (let i = 1; i <= s.max; i++) {
        const colName = `${s.label} ${i}`;
        const correctA = opts[(qGlobalNo - 1) % 5];
        const bMatchCol = i < s.max ? `${s.label} ${i + 1}` : `${s.label} 1`;
        studentRow1[colName] = correctA;
        studentRow2[colName] = i % 4 === 0 ? "" : (i % 3 === 0 ? opts[qGlobalNo % 5] : correctA);
        keyListRows.push({
          "Soru No": qGlobalNo,
          "Sütun Adı": colName,
          "Ders": s.label,
          "Doğru Cevap (A)": correctA,
          "A Grubu Karşılığı": bMatchCol,
          "Doğru Cevap (B)": "",
          "Kazanım": ""
        });
        qGlobalNo++;
      }
    });

    const wb = XLSX.utils.book_new();
    const wsStudents = XLSX.utils.json_to_sheet([studentRow1, studentRow2]);
    XLSX.utils.book_append_sheet(wb, wsStudents, "Ogrenci_Cevaplari");

    const wsKey = XLSX.utils.json_to_sheet(keyListRows);
    XLSX.utils.book_append_sheet(wb, wsKey, "Cevap_Anahtari");

    XLSX.writeFile(wb, `${type}_ornek_sablon_cevap_anahtarli.xlsx`);
  });
}
