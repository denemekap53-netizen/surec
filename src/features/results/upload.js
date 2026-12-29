// Excel'den sonuç yükleme ve değerlendirme
import { AYT_SUBJECTS, TYT_SUBJECTS } from "../../constants/subjects.js";
import { loadAnswerKeyForExamId, renderAnswerKeyTable } from "../answer-key/index.js";
import { buildSubjectKeys, getField } from "./excel-fields.js";
import { loadResults } from "./index.js";
import { ensureStudentProfilesExist } from "./student-profiles.js";
import { loadProfiles } from "../users.js";
import { $, hideAlert, showAlert } from "../../lib/dom.js";
import { calculateTytScore, getResultsTableName } from "../../lib/scoring.js";
import { supabase } from "../../lib/supabase.js";
import { normalizeSlug, parseSinifSube, toNum } from "../../lib/utils.js";
import { state } from "../../state.js";

async function upsertResultsInChunks(tableName, rows, chunkSize = 250) {
  let currentRows = rows;
  const removableCols = new Set([
    "sinav_turu",
    "okul_adi",
    "sinif",
    "kitapcik",
    "ders_detay",
    "academic_year_id"
  ]);
  const totalParts = Math.ceil(currentRows.length / chunkSize);

  for (let i = 0; i < currentRows.length; i += chunkSize) {
    const partIndex = Math.floor(i / chunkSize) + 1;
    showAlert($("resultMsg"), `Supabase'e yükleniyor: ${partIndex} / ${totalParts} parça...`, true);

    const batch = currentRows.slice(i, i + chunkSize);
    const { error: rpcError } = await supabase.rpc("upsert_exam_results_bulk", {
      p_table: tableName,
      p_rows: batch
    });

    if (!rpcError) continue;

    const missingRpc = /upsert_exam_results_bulk|schema cache/i.test(rpcError.message || "");
    if (!missingRpc) {
      return { error: rpcError, partIndex, totalParts };
    }

    let currentBatch = batch;
    let { error: fallbackError } = await supabase
      .from(tableName)
      .upsert(currentBatch, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });

    if (fallbackError) {
      for (let attempt = 0; attempt < removableCols.size; attempt++) {
        const match = String(fallbackError?.message || "").match(
          new RegExp(`Could not find the '([^']+)' column of '${tableName}' in the schema cache`, "i")
        );
        if (!match || !removableCols.has(match[1])) break;
        const missingCol = match[1];
        currentRows = currentRows.map((item) => {
          const copy = { ...item };
          delete copy[missingCol];
          return copy;
        });
        currentBatch = currentRows.slice(i, i + chunkSize);
        const retry = await supabase
          .from(tableName)
          .upsert(currentBatch, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });
        fallbackError = retry.error;
        if (!fallbackError) break;
      }
      if (fallbackError) {
        return { error: fallbackError, partIndex, totalParts };
      }
    }
  }

  return { error: null, partIndex: totalParts, totalParts };
}

export function initResultUpload() {
  $("btnUploadResults")?.addEventListener("click", async () => {
    hideAlert($("resultMsg"));
    if (state.currentProfile?.role !== "super") return;
    const XLSX = await import("xlsx").catch(() => null);
    if (!XLSX) {
      showAlert($("resultMsg"), "Excel kütüphanesi yüklenemedi.");
      return;
    }
    const examId = $("resultUploadExamSelect")?.value;
    const file = $("excelFileInput")?.files?.[0];
    if (!examId) {
      showAlert($("resultMsg"), "Lütfen önce bir sınav seçin.");
      return;
    }
    if (!file) {
      showAlert($("resultMsg"), "Lütfen Excel dosyasını seçin.");
      return;
    }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const type = String(exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const targetTable = getResultsTableName(type);
    const subjects = type === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;

    $("btnUploadResults").disabled = true;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetNames = wb.SheetNames || [];
      if (!sheetNames.length) {
        showAlert($("resultMsg"), "Excel dosyasında sayfa bulunamadı.");
        return;
      }

      const isAnswerKeySheetName = (name) => {
        const n = normalizeSlug(name);
        if (n.includes("ogrenci") || n.includes("student")) return false;
        return n.includes("anahtar") || n.includes("answerkey") || n === "key" || n.includes("cevap_anahtari");
      };

      const keySheetName = sheetNames.find((n) => isAnswerKeySheetName(n));
      const studentSheetName =
        sheetNames.find((n) => normalizeSlug(n).includes("ogrenci") || normalizeSlug(n).includes("student")) ||
        sheetNames.find((n) => n !== keySheetName) ||
        sheetNames[0];
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[studentSheetName], { defval: "" });
      if (!rawRows.length) {
        showAlert($("resultMsg"), `Öğrenci cevapları sayfası boş ("${studentSheetName}").`);
        return;
      }

      let answerKeyMap = { A: null, B: null };
      let answerKeySource = "";
      let parsedAnswerKeyRows = [];
      let answerKeySaveNote = "";
      if (keySheetName) {
        const keyRows = XLSX.utils.sheet_to_json(wb.Sheets[keySheetName], { defval: "" });
        if (keyRows.length) {
          const firstKeyRow = keyRows[0];
          const firstKeys = Object.keys(firstKeyRow);
          const hasHorizontalOpts = firstKeys.filter((k) => /^[A-E]$/i.test(String(firstKeyRow[k] ?? "").trim())).length >= 5;
          if (hasHorizontalOpts) {
            answerKeyMap.A = firstKeyRow;
            answerKeySource = `"${keySheetName}" sayfası (yatay)`;
          } else {
            const mapA = {};
            const mapB = {};
            const matchRefs = {};
            keyRows.forEach((kr, idx) => {
              const colName = String(getField(kr, ["Sütun Adı", "Sutun Adi", "Soru Adı", "Soru"]) || "").trim();
              const qNumRaw = String(getField(kr, ["Soru No", "Soru Numarası", "No"]) || idx + 1).trim();
              const qNum = parseInt(qNumRaw, 10) || (idx + 1);
              const dersVal = String(getField(kr, ["Ders", "Ders Adı", "Branş", "Brans"]) || "").trim();
              const ansA = String(getField(kr, ["Doğru Cevap (A)", "Dogru Cevap (A)", "Cevap A", "A", "Doğru Cevap", "Cevap"]) || "").trim().toUpperCase();
              const ansB = String(getField(kr, ["Doğru Cevap (B)", "Dogru Cevap (B)", "Cevap B", "B"]) || "").trim().toUpperCase();
              const matchA = String(getField(kr, ["A Grubu Karşılığı", "A Grubu Karsiligi", "A Karsiligi", "Karşılık"]) || "").trim();
              const kazanimVal = String(getField(kr, ["Kazanım", "Kazanim", "Konu / Kazanım", "Konu", "Öğrenme Çıktısı", "Ogrenme Ciktisi"]) || "").trim();
              const keyLabel = colName || `Soru ${qNum}`;
              if (/^[A-E]$/.test(ansA)) mapA[keyLabel] = ansA;
              if (/^[A-E]$/.test(ansB)) mapB[keyLabel] = ansB;
              if (matchA) matchRefs[keyLabel] = matchA;
              parsedAnswerKeyRows.push({
                q_no: qNum,
                ders: dersVal,
                col_name: keyLabel,
                ans_a: /^[A-E]$/.test(ansA) ? ansA : "",
                match_a: matchA,
                ans_b: /^[A-E]$/.test(ansB) ? ansB : "",
                kazanim: kazanimVal
              });
            });
            if (Object.keys(mapA).length) {
              answerKeyMap.A = mapA;
              answerKeyMap.B = Object.keys(mapB).length ? mapB : Object.fromEntries(
                Object.keys(mapA).map((k) => {
                  const ref = matchRefs[k];
                  return [k, (ref && mapA[ref]) || mapA[k]];
                })
              );
              parsedAnswerKeyRows = parsedAnswerKeyRows.map((row) => ({
                ...row,
                ans_b: row.ans_b || (row.match_a && mapA[row.match_a]) || row.ans_a || ""
              }));
              answerKeySource = `"${keySheetName}" sayfası (A+B kitapçığı)`;

              const { error: keySaveErr } = await supabase
                .from("exam_answer_keys")
                .upsert(
                  { exam_id: String(examId), rows_json: parsedAnswerKeyRows, updated_at: new Date().toISOString() },
                  { onConflict: "exam_id" }
                );
