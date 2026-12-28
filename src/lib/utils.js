// Metin, sayı, tarih ve sınıf/şube yardımcıları

export function normalizeSlug(str) {
  const map = { ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", İ: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u" };
  return String(str || "")
    .trim()
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => map[ch] || ch)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

export function toNum(v) {
  const s = String(v ?? "").replace(",", ".").trim();
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseSinifSube(sinifValue, subeValue = "") {
  const rawSinif = String(sinifValue ?? "").trim();
  const rawSube = String(subeValue ?? "").trim();
  if (rawSinif && rawSube) {
    return { sinif: rawSinif, sube: rawSube };
  }
  const combined = rawSinif || rawSube;
  if (!combined) return { sinif: null, sube: null };

  const slashMatch = combined.match(/^(\d{1,2})\s*[/\-_]\s*([A-Za-zÇĞİÖŞÜçğıöşü]+)$/);
  if (slashMatch) return { sinif: slashMatch[1], sube: slashMatch[2].toUpperCase() };

  const compactMatch = combined.match(/^(\d{1,2})\s*([A-Za-zÇĞİÖŞÜçğıöşü]+)$/);
  if (compactMatch) return { sinif: compactMatch[1], sube: compactMatch[2].toUpperCase() };

  return { sinif: rawSinif || null, sube: rawSube || null };
}

export function formatSinifSube(profile) {
  const parsed = parseSinifSube(profile?.sinif, profile?.sube);
  if (parsed.sinif && parsed.sube) return `${parsed.sinif}/${parsed.sube}`;
  return parsed.sinif || parsed.sube || "-";
}

export function formatDateTR(isoDate) {
  if (!isoDate) return "-";
  const parts = String(isoDate).split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : isoDate;
}
