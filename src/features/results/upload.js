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
              if (keySaveErr) {
                answerKeySaveNote = ` · Cevap anahtarı kayıt hatası: ${keySaveErr.message}`;
              } else {
                const kazanimCount = parsedAnswerKeyRows.filter((x) => x.kazanim).length;
                answerKeySaveNote = ` · Cevap anahtarı (${parsedAnswerKeyRows.length} soru, ${kazanimCount} kazanım) Supabase'e işlendi`;
                if (String($("answerKeyExamSelect")?.value || "") === String(examId)) {
                  state.currentAnswerKeyRows = parsedAnswerKeyRows;
                  renderAnswerKeyTable();
                }
              }
            }
          }
        }
      }

      const isAnswerKeyRow = (r) => {
        const joined = Object.values(r).slice(0, 6).map((v) => normalizeSlug(v)).join(" ");
        return joined.includes("cevapanahtari") || joined.includes("anahtar") || joined.includes("answerkey");
      };

      const studentRows = [];
      rawRows.forEach((r) => {
        if (isAnswerKeyRow(r)) {
          const bk = String(getField(r, ["Kitapçık", "Kitapcik", "Grup"]) || "A").trim().toUpperCase();
          if (bk.startsWith("B") && !answerKeyMap.B) answerKeyMap.B = r;
          else if (!answerKeyMap.A) answerKeyMap.A = r;
          if (!answerKeySource) answerKeySource = "Aynı sayfadaki Cevap Anahtarı satırı";
        } else {
          studentRows.push(r);
        }
      });

      if (!answerKeyMap.A && !answerKeyMap.B) {
        const savedRows = await loadAnswerKeyForExamId(examId);
        if (Array.isArray(savedRows) && savedRows.length) {
          const mapA = {};
          const mapB = {};
          savedRows.forEach((sr) => {
            const col = String(sr.col_name || "").trim();
            if (!col) return;
            if (/^[A-E]$/.test(String(sr.ans_a || "").toUpperCase())) mapA[col] = String(sr.ans_a).toUpperCase();
            const ref = String(sr.match_a || "").trim();
            const ansB = /^[A-E]$/.test(String(sr.ans_b || "").toUpperCase())
              ? String(sr.ans_b).toUpperCase()
              : (ref && mapA[ref]) || mapA[col];
            if (ansB) mapB[col] = ansB;
          });
          if (Object.keys(mapA).length) {
            answerKeyMap.A = mapA;
            answerKeyMap.B = mapB;
            answerKeySource = "Kayıtlı Cevap Anahtarı sekmesi";
          }
        }
      }

      const answerKeyRow = answerKeyMap.A || answerKeyMap.B;
      const cleanAns = (v) => String(v ?? "").trim().toUpperCase();
      const isValidOpt = (ch) => /^[A-E]$/.test(ch);
      const sampleHeaders = Object.keys(rawRows[0] || {});

      const findSubjectForHeader = (h) => {
        const hn = normalizeSlug(h);
        let best = null;
        let bestLen = 0;
        for (const s of subjects) {
          const bases = [s.label, s.key, ...(s.aliases || [])].map((b) => normalizeSlug(b));
          bases.forEach((b) => {
            if (b.length > bestLen && hn.includes(b)) {
              best = s;
              bestLen = b.length;
            }
          });
        }
        return best;
      };

      const qCols = sampleHeaders.filter((h) => {
        const hn = normalizeSlug(h);
        const hasNum = /\d+/.test(hn);
        const isMeta = ["kurum", "okul", "ogrenci", "no", "numara", "sinif", "sube", "il", "ilce", "puan", "net", "dogru", "yanlis", "bos", "ad", "soyad", "kitapcik"].some((m) => hn === m);
        if (isMeta || !hasNum) return false;
        const kVal = answerKeyRow ? cleanAns(answerKeyRow[h]) : "";
        if (answerKeyRow && isValidOpt(kVal)) return true;
        const firstStuVal = studentRows[0] ? cleanAns(studentRows[0][h]) : "";
        return isValidOpt(firstStuVal) || firstStuVal === "";
      });

      const useQuestionGrading = Boolean(answerKeyRow && qCols.length >= 10);

      const skippedRows = [];
      const duplicateRows = [];
      const seenKeys = new Map();
      const dedupedPayload = [];

      const uniqueKurumCodes = [...new Set(
        studentRows
          .map((r) => String(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]) || "").trim())
          .filter(Boolean)
      )];

      const schoolMap = new Map();
      if (uniqueKurumCodes.length) {
        const [profRes, instRes] = await Promise.all([
          supabase.from("profiles").select("kurum_kodu, il, ilce, full_name").eq("role", "okul").in("kurum_kodu", uniqueKurumCodes),
          supabase.from("institutions").select("kurum_kodu, il, ilce, okul_adi").in("kurum_kodu", uniqueKurumCodes)
        ]);

        if (Array.isArray(instRes.data)) {
          instRes.data.forEach((inst) => {
            schoolMap.set(String(inst.kurum_kodu), { il: inst.il || "", ilce: inst.ilce || "", okul_adi: inst.okul_adi || "" });
          });
        }
        if (Array.isArray(profRes.data)) {
          profRes.data.forEach((p) => {
            const prev = schoolMap.get(String(p.kurum_kodu)) || {};
            schoolMap.set(String(p.kurum_kodu), {
              il: p.il || prev.il || "",
              ilce: p.ilce || prev.ilce || "",
              okul_adi: p.full_name || prev.okul_adi || ""
            });
          });
        }
      }

      const studentUsernames = [...new Set(
        studentRows
          .map((r) => {
            const k = normalizeSlug(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]));
            const o = normalizeSlug(getField(r, ["Öğrenci No", "ogrenci_no", "okul_no", "ogr_no", "no", "numara"]));
            return k && o ? `${k}_${o}` : "";
          })
          .filter(Boolean)
      )];

      const studentProfileMap = new Map();
      if (studentUsernames.length) {
        let { data: stuRows, error: stuErr } = await supabase
          .from("profiles")
          .select("username, kurum_kodu, ogrenci_no, full_name, il, ilce, sinif, sube")
          .eq("role", "ogrenci")
          .in("username", studentUsernames);

        if (stuErr && /column "(sinif|sube)"|Could not find the '(sinif|sube)' column/i.test(stuErr.message || "")) {
          const fallbackStu = await supabase
            .from("profiles")
            .select("username, kurum_kodu, ogrenci_no, full_name, il, ilce")
            .eq("role", "ogrenci")
            .in("username", studentUsernames);
          stuRows = fallbackStu.data;
        }

        if (Array.isArray(stuRows)) {
          stuRows.forEach((sp) => {
            const key = `${normalizeSlug(sp.kurum_kodu)}__${normalizeSlug(sp.ogrenci_no)}`;
            studentProfileMap.set(key, sp);
            if (sp.username) studentProfileMap.set(String(sp.username).toLowerCase(), sp);
          });
        }
      }

      let matchedProfileCount = 0;

      studentRows.forEach((r, idx) => {
        const excelRowNo = idx + 2;
        const kurumKodu = String(getField(r, ["Kurum Kodu", "kurum_kodu", "kurum", "okul_kodu", "kodu"]) || "").trim();
        const ogrenciNo = String(getField(r, ["Öğrenci No", "ogrenci_no", "okul_no", "ogr_no", "no", "numara"]) || "").trim();
        if (!kurumKodu || !ogrenciNo) {
          skippedRows.push(excelRowNo);
          return;
        }

        const uniqueKey = `${kurumKodu}__${ogrenciNo}`;
        if (seenKeys.has(uniqueKey)) duplicateRows.push(excelRowNo);

        const profileKey = `${normalizeSlug(kurumKodu)}__${normalizeSlug(ogrenciNo)}`;
        const matchedProfile =
          studentProfileMap.get(profileKey) ||
          studentProfileMap.get(`${normalizeSlug(kurumKodu)}_${normalizeSlug(ogrenciNo)}`) ||
          null;
        if (matchedProfile) matchedProfileCount++;

        const bookKey = String(getField(r, ["Kitapçık", "Kitapcik", "Grup"]) || "A").trim().toUpperCase();
        const activeKey = bookKey.startsWith("B") ? (answerKeyMap.B || answerKeyMap.A) : (answerKeyMap.A || answerKeyMap.B);

        const detail = {};
        let totD = 0;
        let totY = 0;
        let totBos = 0;

        if (useQuestionGrading && activeKey) {
          const groupCounts = {};
          subjects.forEach((s) => {
            detail[s.label] = { d: 0, y: 0, b: 0, net: 0, max: s.max, group: s.group, sorular: [] };
            groupCounts[s.label] = 0;
          });

          qCols.forEach((colName) => {
            const stuAns = cleanAns(r[colName]);
            const keyAns = cleanAns(activeKey[colName]);
            const sub = findSubjectForHeader(colName) || subjects[0];
            const entry = detail[sub.label];
            const qIndex = ++groupCounts[sub.label];
            entry.max = Math.max(entry.max, qIndex);

            const blank = !isValidOpt(stuAns);
            const correct = !blank && isValidOpt(keyAns) && stuAns === keyAns;

            if (blank) {
              entry.b += 1;
              totBos += 1;
            } else if (correct) {
              entry.d += 1;
              totD += 1;
            } else {
              entry.y += 1;
              totY += 1;
            }

            entry.sorular.push({
              no: qIndex,
              answer: blank ? "" : stuAns,
              key: keyAns,
              correct,
              blank,
              cancelled: false
            });
          });

          Object.keys(detail).forEach((label) => {
            const e = detail[label];
            e.net = Number((e.d - e.y / 4).toFixed(2));
          });
        } else {
          subjects.forEach((s) => {
            const d = toNum(getField(r, buildSubjectKeys(s, ["D", "Dogru", "Doğru", "DOĞRU", "DOGRU"])));
            const y = toNum(getField(r, buildSubjectKeys(s, ["Y", "Yanlis", "Yanlış", "YANLIŞ", "YANLIS"])));
            const bRaw = getField(r, buildSubjectKeys(s, ["B", "Bos", "Boş", "BOŞ", "BOS"]));
            const b = bRaw !== "" ? toNum(bRaw) : Math.max(0, s.max - d - y);
            const nRaw = getField(r, buildSubjectKeys(s, ["N", "Net", "NET"]));
            const n = nRaw !== "" ? toNum(nRaw) : Number((d - y / 4).toFixed(2));
            detail[s.label] = { d, y, b, net: n, max: s.max, group: s.group };
            totD += d;
            totY += y;
            totBos += b;
          });
        }

        const totalNetRaw = useQuestionGrading ? "" : getField(r, ["Toplam Net", "toplam_net", "Net", "net", "Genel Net", "TYT Net", "AYT Net"]);
        const totalNet = totalNetRaw !== "" ? toNum(totalNetRaw) : Number((totD - totY / 4).toFixed(2));
        const rawPuan = toNum(getField(r, ["Puan", "puan", "TYT Puan", "TYT Puanı", "AYT Puan", "AYT Puanı", "Skor", "Toplam Puan", "Genel Puan"]));
        const puan = type === "TYT" ? calculateTytScore(detail, totalNet) : rawPuan;

        const schoolInfo = schoolMap.get(String(kurumKodu)) || {};
        const ilVal = matchedProfile?.il || schoolInfo.il || String(getField(r, ["İl", "il", "İl Adı", "il_adi", "Sehir", "Şehir", "İli"]) || "Rize").trim();
        const ilceVal = matchedProfile?.ilce || schoolInfo.ilce || String(getField(r, ["İlçe", "ilce", "İlçe Adı", "ilce_adi", "Ilce Adi", "İlçesi", "ilcesi", "İLÇE"]) || "").trim() || null;
        const okulAdiVal = schoolInfo.okul_adi || String(getField(r, ["Okul Adı", "okul_adi", "Kurum Adı", "kurum_adi", "Okul", "Kurum"]) || "").trim() || null;

        const excelSinifPart = String(getField(r, ["Sınıf", "sinif", "Sınıfı", "sinifi", "Sınıf/Şube", "Sinif/Sube"]) || "").trim();
        const excelSubePart = String(getField(r, ["Şube", "sube", "Şubesi", "subesi"]) || "").trim();
        const parsedProfileClass = matchedProfile ? parseSinifSube(matchedProfile.sinif, matchedProfile.sube) : { sinif: null, sube: null };
        const parsedExcelClass = parseSinifSube(excelSinifPart, excelSubePart);

        const sinifPart = parsedProfileClass.sinif || parsedExcelClass.sinif || "";
        const subePart = parsedProfileClass.sube || parsedExcelClass.sube || "";
        let sinifCombined = sinifPart;
        if (sinifPart && subePart && !sinifPart.toUpperCase().includes(subePart.toUpperCase())) {
          sinifCombined = `${sinifPart}/${subePart}`;
        } else if (!sinifPart && subePart) {
          sinifCombined = subePart;
        }

        const excelAdSoyad = String(getField(r, ["Ad Soyad", "ad_soyad", "Öğrenci Adı", "Öğrenci", "Adi Soyadi", "Adı Soyadı", "Ad"]) || "").trim();
        const adSoyadVal = (matchedProfile?.full_name || "").trim() || excelAdSoyad || ogrenciNo;

        const record = {
          exam_id: String(examId),
          academic_year_id: exam?.academic_year_id ? String(exam.academic_year_id) : null,
          sinav_turu: type,
          il: ilVal,
          ilce: ilceVal,
          kurum_kodu: kurumKodu,
          okul_adi: okulAdiVal,
          ogrenci_no: ogrenciNo,
          ad_soyad: adSoyadVal,
          sinif: sinifCombined || null,
          kitapcik: bookKey || "A",
          ders_detay: detail,
          toplam_dogru: totD,
          toplam_yanlis: totY,
          toplam_bos: totBos,
          toplam_net: totalNet,
          puan
        };

        if (seenKeys.has(uniqueKey)) {
          dedupedPayload[seenKeys.get(uniqueKey)] = record;
        } else {
          seenKeys.set(uniqueKey, dedupedPayload.length);
          dedupedPayload.push(record);
        }
      });

      const payload = dedupedPayload;
      if (!payload.length) {
        const detectedCols = Object.keys(rawRows[0] || {}).slice(0, 8).join(", ");
        showAlert($("resultMsg"), `Geçerli öğrenci satırı bulunamadı. Okunan sayfa: "${studentSheetName}", ilk sütunlar: [${detectedCols}]`);
        return;
      }

      const modeInfo = useQuestionGrading
        ? `Soru soru değerlendirildi (${qCols.length} soru · ${answerKeySource || "Cevap Anahtarı"})`
        : "Özet D/Y sütunlarından okundu";
      const warnNotes = [modeInfo];
      if (matchedProfileCount > 0) warnNotes.push(`${matchedProfileCount} öğrenci bilgisi profillerden çekildi`);
      if (skippedRows.length) warnNotes.push(`Atlanan satır: ${skippedRows.join(", ")}`);
      if (duplicateRows.length) warnNotes.push(`Mükerrer satır: ${duplicateRows.join(", ")}`);
      const warnSuffix = ` · ${warnNotes.join(" · ")}`;

      const { error } = await supabase.from(targetTable).upsert(payload, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });

      if (error) {
        let currentPayload = payload;
        let lastError = error;
        const removableCols = new Set(["sinav_turu", "okul_adi", "sinif", "kitapcik", "ders_detay", "academic_year_id"]);
        for (let attempt = 0; attempt < removableCols.size; attempt++) {
          const match = String(lastError?.message || "").match(
            new RegExp(`Could not find the '([^']+)' column of '${targetTable}' in the schema cache`, "i")
          );
          if (!match || !removableCols.has(match[1])) break;
          const missingCol = match[1];
          currentPayload = currentPayload.map((item) => {
            const copy = { ...item };
            delete copy[missingCol];
            return copy;
          });
          const retry = await supabase.from(targetTable).upsert(currentPayload, { onConflict: "exam_id,kurum_kodu,ogrenci_no" });
          lastError = retry.error;
          if (!lastError) break;
        }
        if (lastError) {
          showAlert($("resultMsg"), `Supabase kayıt hatası (${targetTable}): ` + lastError.message);
          return;
        }
      }

      $("excelFileInput").value = "";
      const autoRes = await ensureStudentProfilesExist(dedupedPayload);
      const autoUserNote = autoRes.created > 0
        ? ` · ${autoRes.created} yeni öğrenci hesabı oluşturuldu (şifre: 123456)`
        : (autoRes.error ? ` · Öğrenci hesabı oluşturma hatası: ${autoRes.error}` : "");
      showAlert($("resultMsg"), `${payload.length} öğrenci sonucu ${targetTable} tablosuna yüklendi${warnSuffix}${answerKeySaveNote}${autoUserNote}.`, !autoRes.error);
      if (autoRes.created > 0) await loadProfiles();
      if ($("resultFilterExamSelect")) $("resultFilterExamSelect").value = String(examId);
      await loadResults();
    } catch (err) {
      showAlert($("resultMsg"), "Excel okuma hatası: " + (err?.message || err));
    } finally {
      $("btnUploadResults").disabled = false;
    }
  });
}
