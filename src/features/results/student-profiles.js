// Yüklenen sonuçlar için eksik öğrenci hesaplarını açma
import { supabase } from "../../lib/supabase.js";
import { normalizeSlug, parseSinifSube } from "../../lib/utils.js";

export async function ensureStudentProfilesExist(records) {
  if (!Array.isArray(records) || !records.length) return { created: 0, error: null };

  const candidateMap = new Map();
  records.forEach((rec) => {
    const k = normalizeSlug(rec.kurum_kodu);
    const o = normalizeSlug(rec.ogrenci_no);
    if (!k || !o) return;
    const username = `${k}_${o}`;
    const parsedClass = parseSinifSube(rec.sinif, rec.sube);
    if (!candidateMap.has(username)) {
      candidateMap.set(username, {
        role: "ogrenci",
        username,
        full_name: rec.ad_soyad || rec.ogrenci_no,
        password: "123456",
        il: rec.il || "Rize",
        ilce: rec.ilce || null,
        kurum_kodu: String(rec.kurum_kodu).trim(),
        ogrenci_no: String(rec.ogrenci_no).trim(),
        sinif: parsedClass.sinif,
        sube: parsedClass.sube,
        is_active: true
      });
    }
  });

  const usernames = [...candidateMap.keys()];
  if (!usernames.length) return { created: 0, error: null };

  const { data: existingRows, error: checkErr } = await supabase.from("profiles").select("username").in("username", usernames);
  if (checkErr) return { created: 0, error: checkErr.message };

  const existingSet = new Set((existingRows || []).map((r) => String(r.username)));
  const missingUsernames = usernames.filter((u) => !existingSet.has(u));
  if (!missingUsernames.length) return { created: 0, error: null };

  let createdCount = 0;
  const rpcFailures = [];
  for (const u of missingUsernames) {
    const rec = candidateMap.get(u);
    let { error: rpcErr } = await supabase.rpc("create_student_profile", {
      p_username: rec.username,
      p_full_name: rec.full_name,
      p_password: rec.password,
      p_il: rec.il,
      p_ilce: rec.ilce,
      p_kurum_kodu: rec.kurum_kodu,
      p_ogrenci_no: rec.ogrenci_no,
      p_sinif: rec.sinif,
      p_sube: rec.sube
    });
    if (rpcErr && /function .*create_student_profile/i.test(rpcErr.message || "")) {
      const fallbackRpc = await supabase.rpc("create_student_profile", {
        p_username: rec.username,
        p_full_name: rec.full_name,
        p_password: rec.password,
        p_il: rec.il,
        p_ilce: rec.ilce,
        p_kurum_kodu: rec.kurum_kodu,
        p_ogrenci_no: rec.ogrenci_no
      });
      rpcErr = fallbackRpc.error;
    }
    if (!rpcErr) createdCount++;
    else rpcFailures.push({ u, rec, rpcErr });
  }

  if (!rpcFailures.length) return { created: createdCount, error: null };

  const toInsert = rpcFailures.map(({ rec }) => ({
    id: (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      ? crypto.randomUUID()
      : `stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    ...rec
  }));

  let { error: insErr } = await supabase.from("profiles").insert(toInsert);
  if (insErr) {
    const isAuthFk = String(insErr.message || "").includes("profiles_id_fkey");
    if (isAuthFk) {
      return {
        created: createdCount,
        error: "profiles_id_fkey kısıtı nedeniyle tarayıcıdan doğrudan öğrenci profili eklenemedi."
      };
    }
    return { created: createdCount, error: insErr.message };
  }

  return { created: createdCount + toInsert.length, error: null };
}
