// Analiz tabloları ve sıralamalar
import { printStudentReportCard } from "./report-card.js";
import { $, escapeHtml } from "../../lib/dom.js";
import { calculateTytScore } from "../../lib/scoring.js";
import { toNum } from "../../lib/utils.js";
import { state } from "../../state.js";

export function renderAnalysis() {
  const n = state.analysisRows.length;
  const sumD = state.analysisRows.reduce((acc, r) => acc + toNum(r.toplam_dogru), 0);
  const sumNet = state.analysisRows.reduce((acc, r) => acc + toNum(r.toplam_net), 0);
  const sumPuan = state.analysisRows.reduce((acc, r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    return acc + toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
  }, 0);

  if ($("anStatCount")) $("anStatCount").textContent = String(n);
  if ($("anStatDogru")) $("anStatDogru").textContent = n ? (sumD / n).toFixed(2) : "0.00";
  if ($("anStatNet")) $("anStatNet").textContent = n ? (sumNet / n).toFixed(2) : "0.00";
  if ($("anStatPuan")) $("anStatPuan").textContent = n ? (sumPuan / n).toFixed(2) : "0.00";

  // 1. Ders bazlı ortalamalar
  const subjectStats = new Map();
  state.analysisRows.forEach((r) => {
    const det = r.ders_detay;
    if (!det || typeof det !== "object") return;
    Object.entries(det).forEach(([ders, v]) => {
      if (!v || typeof v !== "object") return;
      if (!subjectStats.has(ders)) {
        subjectStats.set(ders, { count: 0, d: 0, y: 0, b: 0, net: 0 });
      }
      const st = subjectStats.get(ders);
      st.count += 1;
      st.d += toNum(v.d);
      st.y += toNum(v.y);
      st.b += toNum(v.b);
      st.net += v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4);
    });
  });

  const SUBJECT_ORDER = [
    "Türkçe",
    "Tarih",
    "Coğrafya",
    "Felsefe",
    "Din Kültürü ve Ahlak Bilgisi",
    "Temel Matematik",
    "Matematik",
    "Fizik",
    "Kimya",
    "Biyoloji",
    "Fen",
    "Edebiyat-Sosyal1",
    "Sosyal2"
  ];
  const getSubjectOrder = (name) => {
    const idx = SUBJECT_ORDER.indexOf(name);
    return idx === -1 ? 999 : idx;
  };
  const subList = [...subjectStats.entries()].sort((a, b) => getSubjectOrder(a[0]) - getSubjectOrder(b[0]));
  if ($("anSubjectCount")) $("anSubjectCount").textContent = `${subList.length} ders`;
  const subBody = $("anSubjectsBody");
  if (subBody) {
    if (!subList.length) {
      subBody.innerHTML = `<tr><td colspan="5" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Ders detayı bulunamadı.</td></tr>`;
    } else {
      subBody.innerHTML = subList.map(([ders, st]) => `
        <tr class="hover:bg-sky-500/5 transition">
          <td class="py-2 px-3.5 font-medium">${escapeHtml(ders)}</td>
          <td class="py-2 px-3.5 font-mono text-xs text-emerald-400">${(st.d / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono text-xs text-rose-400">${(st.y / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono text-xs">${(st.b / st.count).toFixed(2)}</td>
          <td class="py-2 px-3.5 font-mono font-semibold text-sky-400">${(st.net / st.count).toFixed(2)}</td>
        </tr>
      `).join("");
    }
  }

  // 2. İlçe ve Okul sıralamaları
  const subjectNames = subList.map(([ders]) => ders);
  const shortSubjectHeader = (name) => {
    if (name === "Din Kültürü ve Ahlak Bilgisi") return "DKAB Net";
    if (name === "Temel Matematik") return "Temel Mat Net";
    return `${name} Net`;
  };

  const districtMap = new Map();
  const schoolMap = new Map();
  state.analysisRows.forEach((r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    const pVal = toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
    const netVal = toNum(r.toplam_net);
    const ilceKey = String(r.ilce || "Belirtilmemiş").trim();
    if (!districtMap.has(ilceKey)) districtMap.set(ilceKey, { name: ilceKey, count: 0, net: 0, puan: 0, subs: {} });
    const dSt = districtMap.get(ilceKey);
    dSt.count += 1; dSt.net += netVal; dSt.puan += pVal;

    const schoolKey = `${r.kurum_kodu || ""}__${r.okul_adi || "-"}`;
    if (!schoolMap.has(schoolKey)) {
      schoolMap.set(schoolKey, { name: r.okul_adi || r.kurum_kodu || "-", ilce: ilceKey, count: 0, net: 0, puan: 0, subs: {} });
    }
    const sSt = schoolMap.get(schoolKey);
    sSt.count += 1; sSt.net += netVal; sSt.puan += pVal;

    const det = r.ders_detay;
    if (det && typeof det === "object") {
      Object.entries(det).forEach(([ders, v]) => {
        if (!v || typeof v !== "object") return;
        const sNet = v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4);
        if (!dSt.subs[ders]) dSt.subs[ders] = { sum: 0, count: 0 };
        dSt.subs[ders].sum += sNet;
        dSt.subs[ders].count += 1;
        if (!sSt.subs[ders]) sSt.subs[ders] = { sum: 0, count: 0 };
        sSt.subs[ders].sum += sNet;
        sSt.subs[ders].count += 1;
      });
    }
  });

  const subHeaderCells = subjectNames
    .map((ders) => `<th class="py-2.5 px-2.5 whitespace-nowrap text-xs">${escapeHtml(shortSubjectHeader(ders))}</th>`)
    .join("");

  const dHead = $("anDistrictHead");
  if (dHead) {
    dHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3.5">Sıra</th>
        <th class="py-2.5 px-3.5">İlçe</th>
        <th class="py-2.5 px-3.5">Katılımcı</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3.5 whitespace-nowrap">Top. Net Ort.</th>
        <th class="py-2.5 px-3.5 whitespace-nowrap">Puan Ort.</th>
      </tr>`;
  }

  const dList = [...districtMap.values()].sort((a, b) => (b.puan / b.count) - (a.puan / a.count));
  if ($("anDistrictCount")) $("anDistrictCount").textContent = `${dList.length} ilçe`;
  const dBody = $("anDistrictBody");
  const dColspan = 5 + subjectNames.length;
  if (dBody) {
    dBody.innerHTML = dList.length
      ? dList.map((d, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3.5 font-medium whitespace-nowrap">${escapeHtml(d.name)}</td>
            <td class="py-2 px-3.5 font-mono text-xs">${d.count}</td>
            ${subjectNames.map((ders) => {
              const st = d.subs[ders];
              const val = st && st.count ? (st.sum / st.count).toFixed(2) : "-";
              return `<td class="py-2 px-3 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3.5 font-mono text-xs font-semibold text-sky-400">${(d.net / d.count).toFixed(2)}</td>
            <td class="py-2 px-3.5 font-mono font-semibold">${(d.puan / d.count).toFixed(2)}</td>
          </tr>`).join("")
      : `<tr><td colspan="${dColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
  }

  const scHead = $("anSchoolHead");
  if (scHead) {
    scHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3">Sıra</th>
        <th class="py-2.5 px-3">Okul</th>
        <th class="py-2.5 px-3">İlçe</th>
        <th class="py-2.5 px-3">Katılımcı</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3 whitespace-nowrap">Top. Net Ort.</th>
        <th class="py-2.5 px-3 whitespace-nowrap">Puan Ort.</th>
      </tr>`;
  }

  const scList = [...schoolMap.values()].sort((a, b) => (b.puan / b.count) - (a.puan / a.count));
  if ($("anSchoolCount")) $("anSchoolCount").textContent = `${scList.length} okul`;
  const scBody = $("anSchoolBody");
  const scColspan = 6 + subjectNames.length;
  if (scBody) {
    scBody.innerHTML = scList.length
      ? scList.map((s, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3 font-medium max-w-[260px] truncate" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</td>
            <td class="py-2 px-3 text-xs whitespace-nowrap">${escapeHtml(s.ilce)}</td>
            <td class="py-2 px-3 font-mono text-xs">${s.count}</td>
            ${subjectNames.map((ders) => {
              const st = s.subs[ders];
              const val = st && st.count ? (st.sum / st.count).toFixed(2) : "-";
              return `<td class="py-2 px-2.5 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3 font-mono text-xs font-semibold text-sky-400">${(s.net / s.count).toFixed(2)}</td>
            <td class="py-2 px-3 font-mono font-semibold">${(s.puan / s.count).toFixed(2)}</td>
          </tr>`).join("")
      : `<tr><td colspan="${scColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
  }

  // 3. Öğrenci Sıralaması (Karne butonu ile)
  const stHead = $("anStudentHead");
  if (stHead) {
    stHead.innerHTML = `
      <tr>
        <th class="py-2.5 px-3.5">Sıra</th>
        <th class="py-2.5 px-3.5">Öğrenci</th>
        <th class="py-2.5 px-3.5">Okul</th>
        <th class="py-2.5 px-3.5">İlçe</th>
        <th class="py-2.5 px-3.5">Sınıf</th>
        ${subHeaderCells}
        <th class="py-2.5 px-3.5 whitespace-nowrap">Top. Net</th>
        <th class="py-2.5 px-3.5 whitespace-nowrap">Puan</th>
        <th class="py-2.5 px-3.5 text-right whitespace-nowrap">Karne</th>
      </tr>`;
  }

  const stList = [...state.analysisRows].map((r) => {
    const isTyt = String(r.sinav_turu || "").toUpperCase() === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    const pVal = toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
    return { ...r, _pVal: pVal };
  }).sort((a, b) => b._pVal - a._pVal);

  if ($("anStudentCount")) $("anStudentCount").textContent = `${stList.length} öğrenci`;
  const stBody = $("anStudentBody");
  const stColspan = 8 + subjectNames.length;
  if (stBody) {
    if (stList.length) {
      stBody.innerHTML = stList.map((st, i) => `
          <tr class="hover:bg-sky-500/5 transition">
            <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
            <td class="py-2 px-3.5 whitespace-nowrap">
              <div class="font-medium">${escapeHtml(st.ad_soyad || "-")}</div>
              <div class="text-[11px] font-mono" style="color: var(--muted);">No: ${escapeHtml(st.ogrenci_no || "-")}</div>
            </td>
            <td class="py-2 px-3.5 text-xs whitespace-nowrap">${escapeHtml(st.okul_adi || st.kurum_kodu || "-")}</td>
            <td class="py-2 px-3.5 text-xs whitespace-nowrap">${escapeHtml(st.ilce || "-")}</td>
            <td class="py-2 px-3.5 font-mono text-xs whitespace-nowrap">${escapeHtml(st.sinif || "-")}</td>
            ${subjectNames.map((ders) => {
              const v = st.ders_detay && typeof st.ders_detay === "object" ? st.ders_detay[ders] : null;
              const val = v && typeof v === "object"
                ? (v.net !== undefined && v.net !== null && v.net !== "" ? toNum(v.net) : (toNum(v.d) - toNum(v.y) / 4)).toFixed(2)
                : "-";
              return `<td class="py-2 px-3 font-mono text-xs">${val}</td>`;
            }).join("")}
            <td class="py-2 px-3.5 font-mono text-xs font-semibold text-sky-400">${toNum(st.toplam_net).toFixed(2)}</td>
            <td class="py-2 px-3.5 font-mono font-semibold">${st._pVal.toFixed(2)}</td>
            <td class="py-2 px-3.5 text-right whitespace-nowrap">
              <button type="button" data-analysis-karne-idx="${i}" class="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 transition cursor-pointer">
                Karne
              </button>
            </td>
          </tr>`).join("");

      stBody.querySelectorAll("[data-analysis-karne-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.analysisKarneIdx);
          const row = stList[idx];
          if (row) printStudentReportCard([row]);
        });
      });
    } else {
      stBody.innerHTML = `<tr><td colspan="${stColspan}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    }
  }
}
